const Patient = require("../models/Patient");
const Hospital = require("../models/Hospital");
const LocalModel = require("../models/LocalModel");
const GlobalModel = require("../models/GlobalModel");
const { trainLocalModel, federatedAverage, zeroWeights } = require("../utils/federatedLearning");

/**
 * @desc LOCAL MODEL TRAINING - a hospital trains its own model on its own patient
 * data (which never leaves this function's scope) and produces a weight update.
 * Only the resulting weights + sample count are persisted for the server to collect.
 * @route POST /api/federated/train-local
 */
exports.trainLocal = async (req, res) => {
  try {
    const hospitalId = req.user.hospital;

    const latestGlobal = await GlobalModel.findOne().sort({ round: -1 });
    const currentRound = latestGlobal ? latestGlobal.round + 1 : 1;
    const initWeights = latestGlobal ? latestGlobal.weights : null;

    // Local, hospital-only patient records used purely in-memory for this training pass
    const patients = await Patient.find({ hospital: hospitalId }).select("symptoms diagnosis");

    const result = trainLocalModel(patients, initWeights);

    if (result.numSamples === 0 || result.accuracy === null) {
      return res.status(400).json({
        message:
          "Not enough labeled patient records (with diagnosis + symptoms) at this hospital to train and validate a model. At least 5 labeled patients are required.",
      });
    }

    const localModel = await LocalModel.create({
      hospital: hospitalId,
      round: currentRound,
      weights: result.weights,
      numSamples: result.numSamples,
      trainingLoss: result.trainingLoss,
      performanceMetric: { accuracy: result.accuracy },
    });

    await Hospital.findByIdAndUpdate(hospitalId, {
      $inc: { "stats.totalLocalTrainingRounds": 1 },
      "stats.lastTrainedAt": new Date(),
      "stats.totalPatients": patients.length,
    });

    res.status(201).json({
      message: `Local model trained for round ${currentRound}. Only model weight updates were produced — no raw patient data is transmitted.`,
      round: currentRound,
      numSamples: result.numSamples,
      trainingLoss: result.trainingLoss,
      accuracy: result.accuracy,
      localModelId: localModel._id,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

/**
 * @desc MODEL AGGREGATION (runs at the federated server) - collects all hospitals'
 * local weight updates for the current round and combines them via sample-weighted
 * FedAvg into an improved global model, then "distributes" it (made available via
 * GET /api/federated/global-model) back to every participating hospital.
 * @route POST /api/federated/aggregate
 */
exports.aggregateGlobalModel = async (req, res) => {
  try {
    const latestGlobal = await GlobalModel.findOne().sort({ round: -1 });
    const targetRound = latestGlobal ? latestGlobal.round + 1 : 1;

    const localUpdates = await LocalModel.find({ round: targetRound });
    if (localUpdates.length === 0) {
      return res.status(400).json({
        message: `Cannot aggregate round ${targetRound} yet: no hospital has submitted a local model update for it. Log in as a hospital and click "Train Local Model" first, then come back and aggregate.`,
      });
    }

    const aggregatedWeights = federatedAverage(localUpdates);
    const totalSamples = localUpdates.reduce((s, u) => s + u.numSamples, 0);
    const avgLoss =
      localUpdates.reduce((s, u) => s + (u.trainingLoss || 0), 0) / localUpdates.length;
    const avgAcc =
      localUpdates.reduce((s, u) => s + (u.performanceMetric?.accuracy || 0), 0) / localUpdates.length;

    const globalModel = await GlobalModel.create({
      round: targetRound,
      weights: aggregatedWeights,
      contributingHospitals: localUpdates.map((u) => u.hospital),
      totalSamples,
      metrics: { averageTrainingLoss: avgLoss, averageAccuracy: avgAcc },
    });

    res.status(201).json({
      message: `Global model for round ${targetRound} aggregated from ${localUpdates.length} hospital(s) and distributed.`,
      globalModel,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Get the current distributed global model (metadata, not raw weights, for display)
// @route GET /api/federated/global-model
exports.getGlobalModel = async (req, res) => {
  try {
    const latest = await GlobalModel.findOne().sort({ round: -1 }).populate("contributingHospitals", "name");
    if (!latest) return res.json(null);
    res.json(latest);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Full round history for the Federated Learning monitor screen
// @route GET /api/federated/history
exports.getRoundHistory = async (req, res) => {
  try {
    const rounds = await GlobalModel.find()
      .sort({ round: 1 })
      .populate("contributingHospitals", "name")
      .select("round totalSamples metrics lastAggregated contributingHospitals");
    res.json(rounds);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc View this hospital's local training status/history
// @route GET /api/federated/local-status
exports.getLocalStatus = async (req, res) => {
  try {
    const updates = await LocalModel.find({ hospital: req.user.hospital }).sort({ round: -1 });
    const hospital = await Hospital.findById(req.user.hospital);
    res.json({ hospital, updates });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc List all participating hospitals + their contribution stats (federated server view)
// @route GET /api/federated/hospitals
exports.listParticipatingHospitals = async (req, res) => {
  try {
    const hospitals = await Hospital.find();
    res.json(hospitals);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Tells the UI exactly which hospitals have (and haven't) submitted a local
// model update for the NEXT round that would be aggregated, so it can show a clear
// "2 of 3 hospitals ready" status and disable the Aggregate button instead of letting
// the user hit the 400 error from aggregateGlobalModel with no context.
// @route GET /api/federated/round-readiness
exports.getRoundReadiness = async (req, res) => {
  try {
    const latestGlobal = await GlobalModel.findOne().sort({ round: -1 });
    const targetRound = latestGlobal ? latestGlobal.round + 1 : 1;

    const [allHospitals, localUpdates] = await Promise.all([
      Hospital.find().select("name"),
      LocalModel.find({ round: targetRound }).select("hospital"),
    ]);

    const trainedHospitalIds = new Set(localUpdates.map((u) => u.hospital.toString()));

    const hospitals = allHospitals.map((h) => ({
      id: h._id,
      name: h.name,
      trained: trainedHospitalIds.has(h._id.toString()),
    }));

    res.json({
      targetRound,
      totalHospitals: allHospitals.length,
      trainedCount: trainedHospitalIds.size,
      readyToAggregate: trainedHospitalIds.size > 0,
      hospitals,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
