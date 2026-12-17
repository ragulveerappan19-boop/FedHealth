const mongoose = require("mongoose");

// Clinical Knowledge Base used for Treatment Recommendation guidance.
// Entries can come from two sources:
//   - "seed": curated at project setup time (see seed/seed.js)
//   - "ai_generated": automatically created by Gemini the first time a patient is
//     diagnosed with a condition that has no existing knowledge base entry (see
//     utils/aiClinicalInsight.js + analysisController.js). This lets the knowledge
//     base grow to cover new/unanticipated diseases over time instead of being a
//     fixed, closed list.
const KnowledgeBaseSchema = new mongoose.Schema(
  {
    disease: { type: String, required: true, unique: true, trim: true },
    diseaseInfo: { type: String, default: "" },
    commonSymptoms: { type: [String], default: [] },
    treatmentInfo: { type: String, default: "" },
    guidelines: { type: String, default: "" },
    // Precaution / preventive measures - distinct from active treatment: things a
    // patient should do or avoid to prevent worsening or recurrence.
    precautionMeasures: { type: String, default: "" },
    source: { type: String, enum: ["seed", "ai_generated"], default: "seed" },
    // If AI-generated, keep a light audit trail of why (for transparency in review).
    aiGenerationNote: { type: String, default: "" },
    generatedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("KnowledgeBase", KnowledgeBaseSchema);
