const mongoose = require("mongoose");

// Stores each hospital's locally trained model parameters (weights only - never raw patient data).
// These are the "model updates" sent to the FederatedServer for aggregation (FedAvg).
const LocalModelSchema = new mongoose.Schema(
  {
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: "Hospital", required: true },
    round: { type: Number, required: true }, // federated round this update belongs to
    // weights: { diseaseLabel: { symptomKey: number, ...bias: number } }
    weights: { type: mongoose.Schema.Types.Mixed, required: true },
    numSamples: { type: Number, required: true }, // used for weighted FedAvg
    trainingLoss: { type: Number },
    lastTrainedDate: { type: Date, default: Date.now },
    performanceMetric: {
      accuracy: Number,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("LocalModel", LocalModelSchema);
