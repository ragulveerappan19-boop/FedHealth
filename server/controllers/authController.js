const jwt = require("jsonwebtoken");
const Doctor = require("../models/Doctor");
const Hospital = require("../models/Hospital");

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

// @desc Register a new hospital (creates hospital + first hospital_admin doctor account)
// @route POST /api/auth/register-hospital
exports.registerHospital = async (req, res) => {
  try {
    const { hospitalName, location, contact, adminName, username, password, email, phone } = req.body;

    if (!hospitalName || !username || !password || !adminName) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const existing = await Doctor.findOne({ username: username.toLowerCase() });
    if (existing) return res.status(400).json({ message: "Username already taken" });

    const hospital = await Hospital.create({ name: hospitalName, location, contact });

    const admin = await Doctor.create({
      name: adminName,
      username,
      password,
      email,
      phone,
      role: "hospital_admin",
      hospital: hospital._id,
    });

    return res.status(201).json({
      token: generateToken(admin._id),
      user: {
        id: admin._id,
        name: admin.name,
        username: admin.username,
        role: admin.role,
        hospital: { id: hospital._id, name: hospital.name },
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Register a doctor under an existing hospital (must be a valid hospital ID)
// @route POST /api/auth/register-doctor
exports.registerDoctor = async (req, res) => {
  try {
    const { name, username, password, email, phone, hospitalId } = req.body;
    if (!name || !username || !password || !hospitalId) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const hospital = await Hospital.findById(hospitalId);
    if (!hospital) return res.status(404).json({ message: "Hospital not found" });

    const existing = await Doctor.findOne({ username: username.toLowerCase() });
    if (existing) return res.status(400).json({ message: "Username already taken" });

    const doctor = await Doctor.create({
      name,
      username,
      password,
      email,
      phone,
      role: "doctor",
      hospital: hospital._id,
    });

    return res.status(201).json({
      token: generateToken(doctor._id),
      user: {
        id: doctor._id,
        name: doctor.name,
        username: doctor.username,
        role: doctor.role,
        hospital: { id: hospital._id, name: hospital.name },
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Login
// @route POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await Doctor.findOne({ username: (username || "").toLowerCase() }).populate("hospital", "name location");
    if (!user) return res.status(401).json({ message: "Invalid username or password" });

    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ message: "Invalid username or password" });

    return res.json({
      token: generateToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        username: user.username,
        role: user.role,
        hospital: { id: user.hospital._id, name: user.hospital.name },
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Get current logged-in user profile
// @route GET /api/auth/me
exports.getMe = async (req, res) => {
  const user = await Doctor.findById(req.user._id).select("-password").populate("hospital", "name location");
  res.json(user);
};
