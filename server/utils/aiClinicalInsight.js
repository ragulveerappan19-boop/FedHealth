const gemini = require("./geminiService");
const KnowledgeBase = require("../models/KnowledgeBase");

// If the federated model's top prediction confidence falls below this, its guess is
// treated as unreliable/uncertain (with 10 disease classes, a uniform random guess
// would sit around 0.10, so anything meaningfully above that but still low is worth
// flagging rather than presenting as a confident diagnosis).
const LOW_CONFIDENCE_THRESHOLD = parseFloat(process.env.AI_LOW_CONFIDENCE_THRESHOLD) || 0.32;

/**
 * Strips ```json ... ``` code fences (or plain ``` ... ```) that Gemini sometimes
 * wraps JSON responses in, then parses the result. Throws if the remaining text
 * still isn't valid JSON.
 */
function parseJsonResponse(raw) {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Decides whether this case exposes a "knowledge gap": either the federated model
 * wasn't confident in its prediction, or the predicted disease has no knowledge
 * base entry at all (e.g. a diagnosis was manually recorded for a patient that isn't
 * one of the federated model's fixed disease labels).
 */
function detectKnowledgeGap(prediction, kb) {
  if (!kb) {
    return { detected: true, reason: "no_knowledge_base_entry" };
  }
  if (prediction.confidenceScore < LOW_CONFIDENCE_THRESHOLD) {
    return { detected: true, reason: "low_confidence" };
  }
  return { detected: false, reason: null };
}

/**
 * Case 1 (no knowledge gap): asks Gemini for a short personalized recommendation
 * plus precaution/preventive measures, using the existing knowledge base entry as
 * grounding. Does NOT modify the knowledge base.
 */
async function getPersonalizedRecommendation({ patient, symptoms, prediction, kb, patterns }) {
  const systemInstruction = `You are a clinical decision-support assistant embedded in FedHealth, a
privacy-preserving federated learning healthcare platform. You turn a model's raw disease prediction
and general clinical knowledge-base guidance into a short, personalized recommendation for a specific
patient, and always include concrete precaution/preventive measures. You are NOT diagnosing - the
diagnosis is already provided to you. Respond with STRICT JSON ONLY, no markdown fences, no extra text,
matching exactly this shape:
{"recommendationText": "4-6 concise sentences of personalized guidance for the treating doctor, ending with a reminder this is decision support not a replacement for clinical judgement", "precautionMeasures": "3-5 concrete, specific precaution/preventive measures for this patient, as a single readable paragraph or short list of short sentences"}`;

  const userPrompt = `Patient: age ${patient.age}, gender ${patient.gender}.
Recorded symptoms: ${symptoms.join(", ") || "none recorded"}.
Medical history: ${patient.medicalHistory || "none recorded"}.
Model-predicted condition: ${prediction.predictedDisease} (confidence ${(prediction.confidenceScore * 100).toFixed(1)}%).
Other candidate conditions considered: ${prediction.allScores
    .slice(1, 3)
    .map((s) => `${s.disease} (${(s.score * 100).toFixed(1)}%)`)
    .join(", ")}.
Knowledge base treatment info: ${kb.treatmentInfo}.
Knowledge base guidelines: ${kb.guidelines}.
Identified clinical patterns: ${patterns.map((p) => p.identifiedPattern).join("; ") || "none"}.`;

  const raw = await gemini.generateText(systemInstruction, userPrompt, { maxOutputTokens: 450 });
  const parsed = parseJsonResponse(raw);
  return {
    recommendationText: parsed.recommendationText,
    precautionMeasures: parsed.precautionMeasures,
  };
}

/**
 * Case 2 (knowledge gap detected): asks Gemini to independently suggest the most
 * likely diagnosis from the patient's symptoms - NOT limited to the federated
 * model's fixed 10-disease list - and to generate a complete knowledge base entry
 * (disease info, common symptoms, treatment, guidelines, precautions) for it. The
 * new entry is then upserted into the KnowledgeBase collection so every future
 * patient with the same condition benefits immediately, at any hospital.
 */
async function diagnoseAndFillKnowledgeGap({ patient, symptoms, prediction, patterns, reason }) {
  const systemInstruction = `You are a clinical decision-support assistant embedded in FedHealth, a
privacy-preserving federated learning healthcare platform. The platform's federated machine learning
model only recognizes a fixed set of diseases and was either NOT confident in this case, or the
predicted condition has no entry yet in the clinical knowledge base. Your job is to independently
suggest the single most clinically plausible diagnosis from the patient's symptoms (it does NOT need to
match the model's prediction, and can be any real medical condition), and to draft a complete knowledge
base entry for it so the system can recognize and support this condition in the future. You are
assisting a licensed clinician who will review your output - you are not delivering a diagnosis directly
to a patient. Respond with STRICT JSON ONLY, no markdown fences, no extra text, matching exactly this
shape:
{"diseaseName": "Concise standard clinical name of the condition, Title Case",
 "reasoning": "2-3 sentences on why this diagnosis fits the reported symptoms better than the model's fixed-label guess",
 "diseaseInfo": "1-2 sentence general description of the condition",
 "commonSymptoms": ["symptom_key_1", "symptom_key_2"],
 "treatmentInfo": "2-4 sentences of general treatment approach",
 "guidelines": "1-2 sentences of clinical guidance/when to escalate care",
 "precautionMeasures": "3-5 concrete, specific precaution/preventive measures, as a short readable paragraph",
 "recommendationText": "4-6 concise sentences of personalized guidance for THIS patient specifically, ending with a reminder this is decision support not a replacement for clinical judgement"}
For commonSymptoms, use lowercase_with_underscores keys similar to how symptoms were given to you.`;

  const userPrompt = `Patient: age ${patient.age}, gender ${patient.gender}.
Recorded symptoms: ${symptoms.join(", ") || "none recorded"}.
Medical history: ${patient.medicalHistory || "none recorded"}.
Federated model's best guess (${reason === "low_confidence" ? "LOW CONFIDENCE, likely unreliable" : "no knowledge base coverage"}): ${prediction.predictedDisease} (confidence ${(prediction.confidenceScore * 100).toFixed(1)}%).
Full ranked model output: ${prediction.allScores.map((s) => `${s.disease} (${(s.score * 100).toFixed(1)}%)`).join(", ")}.
Identified clinical patterns from this hospital's historical data: ${patterns.map((p) => p.identifiedPattern).join("; ") || "none"}.

Suggest the most plausible diagnosis and draft the knowledge base entry as instructed.`;

  const raw = await gemini.generateText(systemInstruction, userPrompt, { maxOutputTokens: 700, temperature: 0.3 });
  const parsed = parseJsonResponse(raw);

  // Upsert into the shared knowledge base (case-insensitive match on disease name)
  // so this condition is recognized instantly next time, without calling the AI
  // again, and is available to every hospital's doctors immediately.
  const existing = await KnowledgeBase.findOne({
    disease: { $regex: `^${parsed.diseaseName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  });

  let kbEntry;
  if (existing) {
    kbEntry = existing; // don't overwrite an entry that already exists under a slightly different case
  } else {
    kbEntry = await KnowledgeBase.create({
      disease: parsed.diseaseName,
      diseaseInfo: parsed.diseaseInfo,
      commonSymptoms: parsed.commonSymptoms || [],
      treatmentInfo: parsed.treatmentInfo,
      guidelines: parsed.guidelines,
      precautionMeasures: parsed.precautionMeasures,
      source: "ai_generated",
      aiGenerationNote: `Auto-generated after a knowledge gap was detected (${reason}) for a patient case. Reasoning: ${parsed.reasoning}`,
      generatedAt: new Date(),
    });
  }

  return {
    diseaseName: parsed.diseaseName,
    reasoning: parsed.reasoning,
    recommendationText: parsed.recommendationText,
    precautionMeasures: parsed.precautionMeasures,
    kbEntry,
    addedToKnowledgeBase: !existing,
  };
}

module.exports = {
  LOW_CONFIDENCE_THRESHOLD,
  detectKnowledgeGap,
  getPersonalizedRecommendation,
  diagnoseAndFillKnowledgeGap,
};
