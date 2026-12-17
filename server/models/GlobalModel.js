const mongoose = require("mongoose");

// The Federated Server's aggregated global model, versioned by round.
const GlobalModelSchema = new mongoose.Schema(
  {
    round: { type: Number, required: true, unique: true },
    weights: { type: mongoose.Schema.Types.Mixed, required: true },
    contributingHospitals: [{ type: mongoose.Schema.Types.ObjectId, ref: "Hospital" }],
    totalSamples: { type: Number, default: 0 },
    aggregationMethod: { type: String, default: "FedAvg (sample-weighted averaging)" },
    lastAggregated: { type: Date, default: Date.now },
    metrics: {
      averageTrainingLoss: Number,
      averageAccuracy: Number,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("GlobalModel", GlobalModelSchema);
