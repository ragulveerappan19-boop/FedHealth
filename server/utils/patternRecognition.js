const { vectorize: toVector } = require("./federatedLearning");

function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * SIMILAR CASE ANALYSIS - finds previously recorded cases (within the SAME hospital,
 * preserving data locality) whose symptom vectors are most similar to the current case.
 */
function findSimilarCases(currentSymptoms, candidatePatients, topN = 5) {
  const currentVec = toVector(currentSymptoms);
  const scored = candidatePatients
    .map((p) => ({
      patientId: p._id,
      diagnosis: p.diagnosis,
      similarityScore: Number(cosineSimilarity(currentVec, toVector(p.symptoms)).toFixed(4)),
    }))
    .filter((c) => c.similarityScore > 0)
    .sort((a, b) => b.similarityScore - a.similarityScore);

  return scored.slice(0, topN);
}

/**
 * PATTERN RECOGNITION - identifies recurring clinical patterns by looking at which
 * symptom combinations co-occur most frequently with each diagnosis in the local
 * (hospital-only) dataset, plus flags notable patterns in the current case.
 */
function identifyPatterns(currentSymptoms, candidatePatients) {
  const patterns = [];
  const currentSet = new Set(currentSymptoms.map((s) => s.toLowerCase()));

  // Pattern 1: symptom cluster frequency across historical cases sharing >= 2 symptoms
  const overlapping = candidatePatients.filter((p) => {
    const overlap = (p.symptoms || []).filter((s) => currentSet.has(s.toLowerCase()));
    return overlap.length >= 2;
  });

  if (overlapping.length > 0) {
    const diagnosisFrequency = {};
    overlapping.forEach((p) => {
      if (!p.diagnosis) return;
      diagnosisFrequency[p.diagnosis] = (diagnosisFrequency[p.diagnosis] || 0) + 1;
    });
    const sortedDx = Object.entries(diagnosisFrequency).sort((a, b) => b[1] - a[1]);
    sortedDx.slice(0, 3).forEach(([disease, count]) => {
      patterns.push({
        identifiedPattern: `Recurring symptom cluster associated with ${disease}`,
        description: `${count} of ${overlapping.length} clinically similar historical cases at this hospital sharing 2+ symptoms were diagnosed with ${disease}.`,
        confidenceScore: Number((count / overlapping.length).toFixed(4)),
      });
    });
  }

  // Pattern 2: co-occurrence pattern within the current symptom set itself
  if (currentSet.size >= 3) {
    patterns.push({
      identifiedPattern: "Multi-symptom presentation",
      description: `Patient presents with ${currentSet.size} concurrent symptoms (${[...currentSet].join(", ")}), suggesting a systemic rather than isolated condition.`,
      confidenceScore: Math.min(0.5 + currentSet.size * 0.05, 0.95),
    });
  }

  return patterns;
}

module.exports = { cosineSimilarity, findSimilarCases, identifyPatterns };
