const { SYMPTOMS, DISEASES } = require("./symptomVocabulary");

const LEARNING_RATE = parseFloat(process.env.FL_LEARNING_RATE) || 0.1;
const LOCAL_EPOCHS = parseInt(process.env.FL_LOCAL_EPOCHS) || 25;
// L2 regularization strength - penalizes large weights so the model can't just
// memorize noisy/overlapping training data (a major cause of falsely "perfect" accuracy).
const L2_LAMBDA = parseFloat(process.env.FL_L2_LAMBDA) || 0.05;
// Fraction of each hospital's labeled data held out as a validation set. Accuracy is
// always reported on this held-out split, never on the data the model was trained on -
// this is what makes the reported accuracy meaningful instead of an inflated number.
const VALIDATION_SPLIT = parseFloat(process.env.FL_VALIDATION_SPLIT) || 0.2;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Convert a patient's recorded symptom keys into a fixed-length binary feature
 * vector aligned with the shared SYMPTOMS vocabulary.
 */
function vectorize(symptoms = []) {
  const set = new Set((symptoms || []).map((s) => s.toLowerCase().trim()));
  return SYMPTOMS.map((s) => (set.has(s) ? 1 : 0));
}

function sigmoid(z) {
  return 1 / (1 + Math.exp(-z));
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function zeroWeights() {
  // one-vs-rest logistic regression weights per disease: array of SYMPTOMS.length + bias term
  const weights = {};
  DISEASES.forEach((disease) => {
    weights[disease] = new Array(SYMPTOMS.length + 1).fill(0);
  });
  return weights;
}

/**
 * LOCAL TRAINING (runs at a hospital, on that hospital's own patient records only).
 * Trains a one-vs-rest logistic regression classifier per disease using gradient
 * descent with L2 regularization. Only the resulting weight vectors (`weights`) are
 * ever sent to the federated server - the patients[] array with raw symptoms/
 * diagnoses never leaves this function / this hospital's environment.
 *
 * The dataset is split into a training portion and a held-out validation portion.
 * Reported accuracy/loss always come from the validation split the model never
 * trained on, so a "100% accuracy" result can no longer happen just from the model
 * memorizing the data it was shown.
 *
 * @param {Array<{symptoms: string[], diagnosis: string}>} patients local labeled records
 * @param {Object} initWeights weights to warm-start from (e.g. previous global model)
 * @returns {{weights: Object, numSamples: number, trainingLoss: number, accuracy: number, valSamples: number}}
 */
function trainLocalModel(patients, initWeights = null) {
  const labeled = patients.filter(
    (p) => p.diagnosis && DISEASES.includes(p.diagnosis) && p.symptoms && p.symptoms.length > 0
  );

  const weights = initWeights ? JSON.parse(JSON.stringify(initWeights)) : zeroWeights();

  if (labeled.length < 5) {
    // Too little data for a meaningful train/validation split
    return { weights, numSamples: labeled.length, trainingLoss: null, accuracy: null, valSamples: 0 };
  }

  const shuffled = shuffle(labeled);
  const valCount = Math.max(1, Math.round(shuffled.length * VALIDATION_SPLIT));
  const valSet = shuffled.slice(0, valCount);
  const trainSet = shuffled.slice(valCount);

  const Xtrain = trainSet.map((p) => [...vectorize(p.symptoms), 1]);
  const Xval = valSet.map((p) => [...vectorize(p.symptoms), 1]);

  let totalLoss = 0;

  DISEASES.forEach((disease) => {
    const yTrain = trainSet.map((p) => (p.diagnosis === disease ? 1 : 0));
    let w = weights[disease];

    for (let epoch = 0; epoch < LOCAL_EPOCHS; epoch++) {
      const gradients = new Array(w.length).fill(0);

      for (let i = 0; i < Xtrain.length; i++) {
        const z = dot(w, Xtrain[i]);
        const pred = sigmoid(z);
        const error = pred - yTrain[i];
        for (let j = 0; j < w.length; j++) {
          gradients[j] += error * Xtrain[i][j];
        }
      }

      for (let j = 0; j < w.length; j++) {
        // L2 regularization term (skip the bias term at index w.length - 1)
        const reg = j < w.length - 1 ? L2_LAMBDA * w[j] : 0;
        w[j] -= (LEARNING_RATE * (gradients[j] / Xtrain.length + reg));
      }
    }

    weights[disease] = w;
  });

  // Validation loss + accuracy - computed ONLY on the held-out split
  let correct = 0;
  valSet.forEach((p, i) => {
    const scores = DISEASES.map((d) => sigmoid(dot(weights[d], Xval[i])));
    const best = DISEASES[scores.indexOf(Math.max(...scores))];
    if (best === p.diagnosis) correct++;

    const trueIdx = DISEASES.indexOf(p.diagnosis);
    const clippedPred = Math.min(Math.max(scores[trueIdx], 1e-9), 1 - 1e-9);
    totalLoss += -Math.log(clippedPred);
  });

  return {
    weights,
    numSamples: trainSet.length,
    trainingLoss: totalLoss / valSet.length,
    accuracy: correct / valSet.length,
    valSamples: valSet.length,
  };
}

/**
 * FEDERATED AVERAGING (FedAvg) - runs at the federated server.
 * Combines multiple hospitals' local model weight updates into a single improved
 * global model, weighting each hospital's contribution by its number of local
 * training samples. No patient data is used here - only weight vectors.
 *
 * @param {Array<{weights: Object, numSamples: number}>} localUpdates
 * @returns {Object} aggregated global weights
 */
function federatedAverage(localUpdates) {
  const validUpdates = localUpdates.filter((u) => u.numSamples > 0);
  if (validUpdates.length === 0) return zeroWeights();

  const totalSamples = validUpdates.reduce((sum, u) => sum + u.numSamples, 0);
  const aggregated = zeroWeights();

  DISEASES.forEach((disease) => {
    const len = SYMPTOMS.length + 1;
    const combined = new Array(len).fill(0);
    validUpdates.forEach((update) => {
      const w = update.weights[disease] || new Array(len).fill(0);
      const share = update.numSamples / totalSamples;
      for (let j = 0; j < len; j++) combined[j] += w[j] * share;
    });
    aggregated[disease] = combined;
  });

  return aggregated;
}

/**
 * DISEASE PREDICTION using the current global model.
 * Returns a ranked list of {disease, score} plus the top prediction & confidence.
 */
function predictDisease(symptoms, globalWeights) {
  const vec = [...vectorize(symptoms), 1];
  const scores = DISEASES.map((disease) => {
    const w = (globalWeights && globalWeights[disease]) || new Array(SYMPTOMS.length + 1).fill(0);
    return { disease, score: sigmoid(dot(w, vec)) };
  }).sort((a, b) => b.score - a.score);

  const total = scores.reduce((s, x) => s + x.score, 0) || 1;
  const normalized = scores.map((s) => ({
    disease: s.disease,
    score: Number((s.score / total).toFixed(4)),
  }));

  return {
    predictedDisease: normalized[0].disease,
    confidenceScore: normalized[0].score,
    allScores: normalized,
  };
}

module.exports = {
  vectorize,
  trainLocalModel,
  federatedAverage,
  predictDisease,
  zeroWeights,
};
