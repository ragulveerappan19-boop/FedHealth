const mongoose = require("mongoose");

const HospitalSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    location: { type: String, trim: true },
    contact: { type: String, trim: true },
    // Aggregated, non-identifying stats only - raw patient data never leaves the hospital's own Patient records
    stats: {
      totalPatients: { type: Number, default: 0 },
      totalLocalTrainingRounds: { type: Number, default: 0 },
      lastTrainedAt: { type: Date },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Hospital", HospitalSchema);
