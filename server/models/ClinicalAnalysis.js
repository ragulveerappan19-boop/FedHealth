const mongoose = require("mongoose");

const ClinicalAnalysisSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "Patient", required: true },
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true },
    analysedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor" },
    symptoms: { type: [String], default: [] },
    notes: { type: String, default: "" },

    // Disease Prediction output
    prediction: {
      predictedDisease: String,
      confidenceScore: Number,
      allScores: [{ disease: String, score: Number }],
      modelVersion: Number, // which global FL round produced this
    },

    // Pattern Recognition output
    patterns: [
      {
        identifiedPattern: String,
        description: String,
        confidenceScore: Number,
      },
    ],

    // Similar Case Analysis output (references are anonymized - no cross-hospital patient identity is exposed)
    similarCases: [
      {
        similarCaseId: mongoose.Schema.Types.ObjectId,
        similarityScore: Number,
        description: String,
      },
    ],

    // Treatment Recommendation output (from the local clinical knowledge base - this
    // may be a knowledge base entry that was just AI-generated moments earlier for a
    // previously-unknown disease, see knowledgeGap below)
    treatmentRecommendation: {
      treatmentDetails: String,
      guidelines: String,
      recommendationDate: { type: Date, default: Date.now },
    },

    // AI-Enhanced Recommendation - optional, generated via the Gemini API. Personalizes
    // the knowledge-base guidance to this specific patient's age/gender/symptoms/history,
    // and always includes preventive/precaution measures.
    // Left empty if GEMINI_API_KEY is not configured or the API call fails.
    aiRecommendation: {
      text: String,
      precautionMeasures: String,
      generatedAt: Date,
      model: String,
    },

    // KNOWLEDGE GAP HANDLING: the federated model only predicts from a fixed set of
    // diseases, and the knowledge base only covers diseases someone has added. When
    // the federated model's confidence is low OR the predicted disease has no
    // knowledge base entry, Gemini is asked to independently suggest a diagnosis
    // (not limited to the fixed disease list) and to generate a full knowledge base
    // entry (treatment, guidelines, precautions) for it, which is then saved to the
    // KnowledgeBase collection so future patients with the same condition benefit
    // immediately without needing the AI again.
    knowledgeGap: {
      detected: { type: Boolean, default: false },
      reason: String, // e.g. "low_confidence" | "no_knowledge_base_entry"
      aiSuggestedDiagnosis: String,
      aiReasoning: String,
      addedToKnowledgeBase: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ClinicalAnalysis", ClinicalAnalysisSchema);
