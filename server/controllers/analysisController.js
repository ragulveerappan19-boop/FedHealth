const Patient = require("../models/Patient");
const ClinicalAnalysis = require("../models/ClinicalAnalysis");
const GlobalModel = require("../models/GlobalModel");
const KnowledgeBase = require("../models/KnowledgeBase");
const { predictDisease, zeroWeights } = require("../utils/federatedLearning");
const {
  findSimilarCases,
  identifyPatterns,
} = require("../utils/patternRecognition");
const gemini = require("../utils/geminiService");
const aiInsight = require("../utils/aiClinicalInsight");

/**
 * Orchestrates the AI-assisted portion of the analysis:
 *  - If the federated model was confident AND the predicted disease already has a
 *    knowledge base entry, Gemini just personalizes that existing guidance and adds
 *    precaution measures (no knowledge base changes).
 *  - If the federated model's confidence was low, OR the predicted disease has no
 *    knowledge base entry at all, this is treated as a "knowledge gap": Gemini
 *    independently suggests the most plausible diagnosis (not limited to the fixed
 *    federated disease list), drafts a full knowledge base entry for it (treatment,
 *    guidelines, precautions), and that entry is saved into the KnowledgeBase
 *    collection so it's instantly available for every future patient/hospital.
 * Never throws - returns a result object with `aiRecommendation` and/or
 * `knowledgeGap` left empty on any failure (missing API key, network error, bad
 * JSON from the model, etc.) so the rest of the analysis pipeline is unaffected.
 */
async function buildAIAssistedInsight({
  patient,
  symptoms,
  prediction,
  kb,
  patterns,
}) {
  if (!gemini.isConfigured()) {
    return {
      aiRecommendation: null,
      knowledgeGap: null,
      treatmentOverride: null,
    };
  }

  const gap = aiInsight.detectKnowledgeGap(prediction, kb);

  try {
    if (!gap.detected) {
      const result = await aiInsight.getPersonalizedRecommendation({
        patient,
        symptoms,
        prediction,
        kb,
        patterns,
      });
      return {
        aiRecommendation: {
          text: result.recommendationText,
          precautionMeasures: result.precautionMeasures,
          generatedAt: new Date(),
          model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
        },
        knowledgeGap: { detected: false },
        treatmentOverride: null,
      };
    }

    // Knowledge gap: ask Gemini for an independent diagnosis + build a new KB entry
    const result = await aiInsight.diagnoseAndFillKnowledgeGap({
      patient,
      symptoms,
      prediction,
      patterns,
      reason: gap.reason,
    });

    return {
      aiRecommendation: {
        text: result.recommendationText,
        precautionMeasures: result.precautionMeasures,
        generatedAt: new Date(),
        model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      },
      knowledgeGap: {
        detected: true,
        reason: gap.reason,
        aiSuggestedDiagnosis: result.diseaseName,
        aiReasoning: result.reasoning,
        addedToKnowledgeBase: result.addedToKnowledgeBase,
      },
      // Use the freshly generated (or matched) knowledge base entry as this
      // analysis's treatment recommendation, instead of the generic "not found" text.
      treatmentOverride: {
        treatmentDetails: result.kbEntry.treatmentInfo,
        guidelines: result.kbEntry.guidelines,
      },
    };
  } catch (err) {
    console.warn("[FedHealth] AI-assisted insight skipped:", err.message);
    return {
      aiRecommendation: null,
      knowledgeGap: gap.detected
        ? { ...gap, addedToKnowledgeBase: false }
        : null,
      treatmentOverride: null,
    };
  }
}

/**
 * @desc Analyse a patient case: runs Disease Prediction (using the current federated
 * global model), Pattern Recognition, Similar Case Analysis, and Treatment
 * Recommendation (with AI-assisted knowledge-gap filling and precaution measures),
 * then stores + returns the full Clinical Decision Support result.
 * @route POST /api/analysis/:patientId
 */
exports.analysePatientCase = async (req, res) => {
  try {
    const patient = await Patient.findOne({
      _id: req.params.patientId,
      hospital: req.user.hospital,
    });
    if (!patient) return res.status(404).json({ message: "Patient not found" });

    const symptoms =
      req.body.symptoms && req.body.symptoms.length
        ? req.body.symptoms
        : patient.symptoms;
    if (!symptoms || symptoms.length === 0) {
      return res
        .status(400)
        .json({ message: "Patient has no recorded symptoms to analyse" });
    }

    // 1. DISEASE PREDICTION - uses the latest aggregated global model from the federated server
    const latestGlobal = await GlobalModel.findOne().sort({ round: -1 });
    const globalWeights = latestGlobal ? latestGlobal.weights : zeroWeights();
    const prediction = predictDisease(symptoms, globalWeights);

    // 2 & 3. PATTERN RECOGNITION + SIMILAR CASE ANALYSIS - restricted to this hospital's
    // own historical records only (data locality preserved)
    const historicalPatients = await Patient.find({
      hospital: req.user.hospital,
      _id: { $ne: patient._id },
      diagnosis: { $ne: "" },
    }).select("symptoms diagnosis");

    const patterns = identifyPatterns(symptoms, historicalPatients);
    const similar = findSimilarCases(symptoms, historicalPatients, 5);

    // 4. TREATMENT RECOMMENDATION - lookup from clinical knowledge base
    const kb = await KnowledgeBase.findOne({
      disease: prediction.predictedDisease,
    });

    // 5. AI-ASSISTED INSIGHT: personalized recommendation + precaution measures always;
    // if there's a knowledge gap (low confidence or disease missing from the knowledge
    // base), Gemini also supplies an independent diagnosis and a brand-new knowledge
    // base entry gets created automatically. Silently skipped if no API key is set.
    const { aiRecommendation, knowledgeGap, treatmentOverride } =
      await buildAIAssistedInsight({
        patient,
        symptoms,
        prediction,
        kb,
        patterns,
      });

    const treatmentRecommendation =
      treatmentOverride ||
      (kb
        ? { treatmentDetails: kb.treatmentInfo, guidelines: kb.guidelines }
        : {
            treatmentDetails:
              "No specific treatment record found in the knowledge base for this condition.",
            guidelines:
              "Please consult a specialist for further clinical evaluation.",
          });

    const analysis = await ClinicalAnalysis.create({
      patient: patient._id,
      hospital: req.user.hospital,
      analysedBy: req.user._id,
      symptoms,
      notes: req.body.notes || "",
      prediction: {
        predictedDisease: prediction.predictedDisease,
        confidenceScore: prediction.confidenceScore,
        allScores: prediction.allScores,
        modelVersion: latestGlobal ? latestGlobal.round : 0,
      },
      patterns,
      similarCases: similar.map((s) => ({
        similarCaseId: s.patientId,
        similarityScore: s.similarityScore,
        description: `Similar case (diagnosis: ${s.diagnosis || "unrecorded"}), similarity ${(s.similarityScore * 100).toFixed(1)}%`,
      })),
      treatmentRecommendation,
      aiRecommendation: aiRecommendation || undefined,
      knowledgeGap: knowledgeGap || undefined,
    });

    res.status(201).json(analysis);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Get all past analyses for a patient
// @route GET /api/analysis/patient/:patientId
exports.getAnalysesForPatient = async (req, res) => {
  try {
    const analyses = await ClinicalAnalysis.find({
      patient: req.params.patientId,
      hospital: req.user.hospital,
    }).sort({ createdAt: -1 });
    res.json(analyses);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Get single analysis result by id
// @route GET /api/analysis/:id
exports.getAnalysisById = async (req, res) => {
  try {
    const analysis = await ClinicalAnalysis.findOne({
      _id: req.params.id,
      hospital: req.user.hospital,
    }).populate("patient", "name age gender");
    if (!analysis)
      return res.status(404).json({ message: "Analysis not found" });
    res.json(analysis);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
