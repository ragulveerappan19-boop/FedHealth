const Patient = require("../models/Patient");
const { DISEASES } = require("../utils/symptomVocabulary");

// @desc Register a new patient (Data Preprocessing happens implicitly on save: symptoms
// are normalized to the standardized vocabulary keys before storage)
// @route POST /api/patients
exports.registerPatient = async (req, res) => {
  try {
    const { name, age, gender, contact, medicalHistory, symptoms, diagnosis } = req.body;
    if (!name || !age || !gender) {
      return res.status(400).json({ message: "Name, age and gender are required" });
    }

    const normalizedSymptoms = (symptoms || []).map((s) => s.toLowerCase().trim().replace(/\s+/g, "_"));

    const patient = await Patient.create({
      name,
      age,
      gender,
      contact,
      medicalHistory,
      symptoms: normalizedSymptoms,
      diagnosis: diagnosis || "",
      hospital: req.user.hospital,
      registeredBy: req.user._id,
    });

    res.status(201).json(patient);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Search / list patients within the logged-in doctor's hospital only
// (data locality is enforced at the query level - hospitals never see each other's patients)
// @route GET /api/patients
exports.listPatients = async (req, res) => {
  try {
    const { q } = req.query;
    const filter = { hospital: req.user.hospital };
    if (q) filter.name = { $regex: q, $options: "i" };
    const patients = await Patient.find(filter).sort({ createdAt: -1 });
    res.json(patients);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc View a single patient (must belong to the doctor's own hospital)
// @route GET /api/patients/:id
exports.getPatient = async (req, res) => {
  try {
    const patient = await Patient.findOne({ _id: req.params.id, hospital: req.user.hospital });
    if (!patient) return res.status(404).json({ message: "Patient not found" });
    res.json(patient);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Update patient info (e.g. add symptoms, confirm diagnosis)
// @route PUT /api/patients/:id
exports.updatePatient = async (req, res) => {
  try {
    const patient = await Patient.findOne({ _id: req.params.id, hospital: req.user.hospital });
    if (!patient) return res.status(404).json({ message: "Patient not found" });

    const { name, age, gender, contact, medicalHistory, symptoms, diagnosis } = req.body;
    if (name !== undefined) patient.name = name;
    if (age !== undefined) patient.age = age;
    if (gender !== undefined) patient.gender = gender;
    if (contact !== undefined) patient.contact = contact;
    if (medicalHistory !== undefined) patient.medicalHistory = medicalHistory;
    if (symptoms !== undefined) patient.symptoms = symptoms.map((s) => s.toLowerCase().trim().replace(/\s+/g, "_"));
    if (diagnosis !== undefined) patient.diagnosis = diagnosis;

    await patient.save();
    res.json(patient);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Delete a patient record
// @route DELETE /api/patients/:id
exports.deletePatient = async (req, res) => {
  try {
    const patient = await Patient.findOneAndDelete({ _id: req.params.id, hospital: req.user.hospital });
    if (!patient) return res.status(404).json({ message: "Patient not found" });
    res.json({ message: "Patient deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.supportedDiseases = async (req, res) => {
  res.json(DISEASES);
};
