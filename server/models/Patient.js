const mongoose = require("mongoose");

const PatientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true },
    gender: { type: String, enum: ["male", "female", "other"], required: true },
    contact: { type: String, trim: true },
    medicalHistory: { type: String, trim: true, default: "" },
    // Symptoms recorded as an array of standardized symptom keys (see utils/symptomVocabulary.js)
    symptoms: { type: [String], default: [] },
    diagnosis: { type: String, trim: true, default: "" }, // confirmed/known label, used as local training label
    // Data never leaves this hospital's record - only derived model weights are shared with the federated server
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true },
    registeredBy: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor" },
    registrationDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Patient", PatientSchema);
