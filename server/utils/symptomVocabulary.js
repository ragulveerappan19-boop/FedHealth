/**
 * Fixed vocabulary of standardized symptom keys and disease labels used across all
 * participating hospitals. In a real deployment this would be a shared clinical
 * ontology (e.g. SNOMED CT codes) agreed upon by all organizations, so that every
 * hospital encodes patient symptoms into the SAME feature space without ever
 * exchanging the underlying patient records.
 */

const SYMPTOMS = [
  "fever",
  "cough",
  "fatigue",
  "shortness_of_breath",
  "chest_pain",
  "headache",
  "sore_throat",
  "runny_nose",
  "body_ache",
  "nausea",
  "vomiting",
  "diarrhea",
  "abdominal_pain",
  "loss_of_appetite",
  "excessive_thirst",
  "frequent_urination",
  "blurred_vision",
  "weight_loss",
  "joint_pain",
  "skin_rash",
  "itching",
  "dizziness",
  "palpitations",
  "high_blood_pressure_history",
  "sweating",
  "swelling",
  "numbness",
  "confusion",
  "chills",
  "wheezing",
];

const DISEASES = [
  "Influenza",
  "Common Cold",
  "COVID-19",
  "Type 2 Diabetes",
  "Hypertension",
  "Asthma",
  "Gastroenteritis",
  "Migraine",
  "Coronary Artery Disease",
  "Allergic Dermatitis",
];

module.exports = { SYMPTOMS, DISEASES };
