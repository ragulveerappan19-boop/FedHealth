/**
 * Seed script: populates the Clinical Knowledge Base used for Treatment
 * Recommendation, and optionally creates demo hospitals/doctors/patients so the
 * federated learning simulation has data to train on immediately.
 *
 * Run with: npm run seed   (from the /server directory)
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Hospital = require("../models/Hospital");
const Doctor = require("../models/Doctor");
const Patient = require("../models/Patient");
const KnowledgeBase = require("../models/KnowledgeBase");
const { DISEASES } = require("../utils/symptomVocabulary");

const knowledgeBaseData = [
  {
    disease: "Influenza",
    diseaseInfo: "A contagious viral respiratory infection affecting the nose, throat and lungs.",
    commonSymptoms: ["fever", "cough", "body_ache", "fatigue", "chills", "headache"],
    treatmentInfo: "Rest, fluids, antiviral medication (e.g. oseltamivir) if started within 48 hours, antipyretics for fever.",
    guidelines: "Isolate to prevent spread; seek care urgently if breathing difficulty or persistent high fever occurs.",
    precautionMeasures: "Get an annual flu vaccine, wash hands frequently, avoid close contact with sick individuals, and cover coughs/sneezes to limit spread.",
  },
  {
    disease: "Common Cold",
    diseaseInfo: "A mild viral infection of the upper respiratory tract.",
    commonSymptoms: ["runny_nose", "sore_throat", "cough", "sneezing", "headache"],
    treatmentInfo: "Supportive care: rest, hydration, over-the-counter decongestants and analgesics as needed.",
    guidelines: "Usually self-limiting within 7-10 days; seek care if symptoms worsen or persist beyond two weeks.",
    precautionMeasures: "Wash hands often, avoid touching the face, disinfect shared surfaces, and stay home while symptomatic to avoid spreading it to others.",
  },
  {
    disease: "COVID-19",
    diseaseInfo: "A respiratory illness caused by SARS-CoV-2, ranging from mild to severe.",
    commonSymptoms: ["fever", "cough", "shortness_of_breath", "fatigue", "loss_of_appetite"],
    treatmentInfo: "Supportive care for mild cases; antivirals or monoclonal antibodies for high-risk patients per current protocols.",
    guidelines: "Isolate per local health guidance; seek emergency care for breathing difficulty or persistent chest pain.",
    precautionMeasures: "Stay current on recommended vaccinations, wear a mask in crowded indoor settings if immunocompromised, ventilate indoor spaces, and test if exposed or symptomatic.",
  },
  {
    disease: "Type 2 Diabetes",
    diseaseInfo: "A chronic metabolic disorder characterized by insulin resistance and elevated blood glucose.",
    commonSymptoms: ["excessive_thirst", "frequent_urination", "fatigue", "blurred_vision", "weight_loss"],
    treatmentInfo: "Lifestyle modification (diet, exercise), metformin or other glucose-lowering agents as prescribed, regular glucose monitoring.",
    guidelines: "Requires ongoing endocrinology follow-up and periodic HbA1c monitoring.",
    precautionMeasures: "Maintain a balanced low-sugar diet, exercise regularly, monitor blood glucose as advised, inspect feet daily for injuries, and attend regular eye/kidney screenings.",
  },
  {
    disease: "Hypertension",
    diseaseInfo: "Chronic elevation of arterial blood pressure, often asymptomatic until advanced.",
    commonSymptoms: ["headache", "dizziness", "chest_pain", "high_blood_pressure_history", "palpitations"],
    treatmentInfo: "Lifestyle changes (sodium reduction, exercise) and antihypertensive medication as clinically indicated.",
    guidelines: "Regular blood pressure monitoring; refer to cardiology if resistant to first-line therapy.",
    precautionMeasures: "Reduce dietary sodium, limit alcohol, maintain a healthy weight, exercise regularly, manage stress, and take prescribed medication consistently.",
  },
  {
    disease: "Asthma",
    diseaseInfo: "A chronic inflammatory airway disease causing episodic breathing difficulty.",
    commonSymptoms: ["wheezing", "shortness_of_breath", "cough", "chest_pain"],
    treatmentInfo: "Inhaled bronchodilators for acute relief, inhaled corticosteroids for long-term control.",
    guidelines: "Develop an asthma action plan; seek urgent care for severe attacks unresponsive to rescue inhaler.",
    precautionMeasures: "Identify and avoid personal triggers (allergens, smoke, cold air), keep a rescue inhaler accessible at all times, and get a yearly flu vaccine.",
  },
  {
    disease: "Gastroenteritis",
    diseaseInfo: "Inflammation of the stomach and intestines, usually due to infection.",
    commonSymptoms: ["nausea", "vomiting", "diarrhea", "abdominal_pain", "fever"],
    treatmentInfo: "Oral rehydration therapy, dietary adjustment, antiemetics if needed; antibiotics only if bacterial cause confirmed.",
    guidelines: "Monitor for dehydration; seek care if symptoms persist beyond 48-72 hours or blood is present in stool.",
    precautionMeasures: "Practice good hand hygiene, ensure safe food/water handling, avoid preparing food for others while symptomatic, and stay hydrated with oral rehydration solutions.",
  },
  {
    disease: "Migraine",
    diseaseInfo: "A neurological condition causing recurrent, often severe headaches.",
    commonSymptoms: ["headache", "nausea", "blurred_vision", "dizziness"],
    treatmentInfo: "Analgesics or triptans for acute attacks; preventive medication for frequent episodes.",
    guidelines: "Identify and avoid personal triggers; refer to neurology if attacks are frequent or atypical.",
    precautionMeasures: "Maintain regular sleep and meal schedules, stay hydrated, limit caffeine/alcohol, manage stress, and keep a headache diary to identify triggers.",
  },
  {
    disease: "Coronary Artery Disease",
    diseaseInfo: "Narrowing of the coronary arteries reducing blood flow to the heart muscle.",
    commonSymptoms: ["chest_pain", "shortness_of_breath", "fatigue", "sweating", "palpitations"],
    treatmentInfo: "Lifestyle modification, statins, antiplatelet therapy, and possible revascularization depending on severity.",
    guidelines: "Urgent cardiology referral for new or worsening chest pain; treat as emergency if acute coronary syndrome suspected.",
    precautionMeasures: "Quit smoking, adopt a heart-healthy diet, exercise regularly under medical guidance, manage cholesterol/blood pressure, and take prescribed medications consistently.",
  },
  {
    disease: "Allergic Dermatitis",
    diseaseInfo: "Inflammatory skin reaction triggered by contact with an allergen or irritant.",
    commonSymptoms: ["skin_rash", "itching", "swelling"],
    treatmentInfo: "Topical corticosteroids, antihistamines for itching, and avoidance of the identified trigger.",
    guidelines: "Refer to dermatology or allergy specialist if reactions are recurrent or severe.",
    precautionMeasures: "Identify and avoid the triggering allergen/irritant, moisturize skin regularly, use fragrance-free products, and avoid scratching affected areas.",
  },
];

const ALL_SYMPTOMS = require("../utils/symptomVocabulary").SYMPTOMS;

const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Krishna", "Ishaan", "Rohan",
  "Ananya", "Diya", "Saanvi", "Aadhya", "Kiara", "Myra", "Anika", "Riya", "Priya", "Meera",
  "Karthik", "Suresh", "Ramesh", "Lakshmi", "Deepa", "Sanjay", "Vikram", "Anitha", "Rahul", "Divya",
];
const LAST_NAMES = [
  "Kumar", "Sharma", "Iyer", "Reddy", "Nair", "Menon", "Rao", "Pillai", "Gupta", "Verma",
  "Krishnan", "Subramanian", "Chatterjee", "Mukherjee", "Desai", "Joshi", "Patel", "Naidu",
];

function randomName() {
  return `${FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)]} ${
    LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)]
  }`;
}

function sampleSubset(arr, minFrac = 0.55, maxFrac = 1.0) {
  const frac = minFrac + Math.random() * (maxFrac - minFrac);
  const n = Math.max(1, Math.round(arr.length * frac));
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, n);
}

/**
 * Generates a large, realistically NOISY synthetic per-hospital dataset so that
 * (a) each hospital has genuinely different local data (true data heterogeneity
 *     across institutions, as real federated learning assumes), and
 * (b) the resulting model is NOT trivially 100% accurate, because:
 *       - patients only show a random SUBSET of their disease's typical symptoms
 *         (real patients rarely present with every textbook symptom),
 *       - unrelated "confounding" symptoms are occasionally added (comorbidities,
 *         unrelated complaints, data-entry noise),
 *       - a small fraction of cases are genuinely ambiguous / mislabeled, mimicking
 *         real-world diagnostic uncertainty and inter-hospital label inconsistency.
 */
function synthPatients(diseaseSymptomMap, count, hospitalBias) {
  const patients = [];
  const diseases = Object.keys(diseaseSymptomMap);

  // Give each hospital a skewed disease distribution (not uniform) to simulate
  // real institutions seeing different case mixes (e.g. a cardiac-heavy hospital
  // vs a general-practice clinic) - this is the "data heterogeneity" FL papers discuss.
  const weights = diseases.map((_, i) => 1 + ((i + hospitalBias * 3) % diseases.length));
  const weightSum = weights.reduce((a, b) => a + b, 0);

  function pickWeightedDisease() {
    let r = Math.random() * weightSum;
    for (let i = 0; i < diseases.length; i++) {
      r -= weights[i];
      if (r <= 0) return diseases[i];
    }
    return diseases[diseases.length - 1];
  }

  for (let i = 0; i < count; i++) {
    const disease = pickWeightedDisease();
    const coreSymptoms = diseaseSymptomMap[disease];

    // 1. Present with a realistic random SUBSET of the disease's known symptoms
    let symptoms = sampleSubset(coreSymptoms, 0.5, 1.0);

    // 2. ~30% chance: add 1-2 unrelated/confounding symptoms (comorbidity or noise)
    if (Math.random() < 0.3) {
      const extra = ALL_SYMPTOMS[Math.floor(Math.random() * ALL_SYMPTOMS.length)];
      if (!symptoms.includes(extra)) symptoms.push(extra);
    }
    if (Math.random() < 0.12) {
      const extra2 = ALL_SYMPTOMS[Math.floor(Math.random() * ALL_SYMPTOMS.length)];
      if (!symptoms.includes(extra2)) symptoms.push(extra2);
    }

    // 3. ~6% chance: genuinely ambiguous/borderline case - blend in another disease's
    //    symptom subset too, simulating real diagnostic overlap and occasional
    //    inter-hospital labeling disagreement
    let diagnosis = disease;
    if (Math.random() < 0.06) {
      const otherDisease = diseases[Math.floor(Math.random() * diseases.length)];
      if (otherDisease !== disease) {
        const otherSubset = sampleSubset(diseaseSymptomMap[otherDisease], 0.3, 0.6);
        symptoms = [...new Set([...symptoms, ...otherSubset])];
      }
    }

    patients.push({
      name: randomName(),
      age: 5 + Math.floor(Math.random() * 85),
      gender: ["male", "female", "other"][Math.floor(Math.random() * 3)],
      symptoms,
      diagnosis,
    });
  }
  return patients;
}

const run = async () => {
  await connectDB();

  console.log("Clearing existing demo/knowledge-base data...");
  await KnowledgeBase.deleteMany({});
  await KnowledgeBase.insertMany(knowledgeBaseData);
  console.log(`Inserted ${knowledgeBaseData.length} knowledge base entries.`);

  const diseaseSymptomMap = {};
  knowledgeBaseData.forEach((k) => (diseaseSymptomMap[k.disease] = k.commonSymptoms));

  const shouldSeedDemo = process.argv.includes("--demo");
  if (!shouldSeedDemo) {
    console.log("Skipping demo hospitals/doctors/patients (run with --demo to include them).");
    await mongoose.disconnect();
    return;
  }

  await Hospital.deleteMany({});
  await Doctor.deleteMany({});
  await Patient.deleteMany({});

  const hospitalDefs = [
    { name: "City General Hospital", location: "Chennai", contact: "044-1000001" },
    { name: "Riverside Medical Center", location: "Bengaluru", contact: "080-2000002" },
    { name: "Sunrise Community Hospital", location: "Hyderabad", contact: "040-3000003" },
  ];

  let bias = 0;
  for (const def of hospitalDefs) {
    const hospital = await Hospital.create(def);

    await Doctor.create({
      name: `Dr. Admin (${def.name})`,
      username: `${def.name.split(" ")[0].toLowerCase()}admin`,
      password: "password123",
      role: "hospital_admin",
      hospital: hospital._id,
      email: `admin@${def.name.split(" ")[0].toLowerCase()}.demo`,
    });

    const patientsData = synthPatients(diseaseSymptomMap, 400, bias);
    const patientsToInsert = patientsData.map((p) => ({ ...p, hospital: hospital._id }));
    await Patient.insertMany(patientsToInsert);

    console.log(`Seeded hospital "${def.name}" with 1 admin doctor and ${patientsToInsert.length} demo patients (realistic, noisy symptom data).`);
    console.log(`  Login -> username: ${def.name.split(" ")[0].toLowerCase()}admin / password: password123`);
    bias++;
  }

  console.log("\nDemo seed complete. Now run: POST /api/federated/train-local (as each hospital) then /api/federated/aggregate to run a federated round.");
  await mongoose.disconnect();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
