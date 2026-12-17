const jwt = require("jsonwebtoken");
const Doctor = require("../models/Doctor");

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Not authorized, no token provided" });
    }
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await Doctor.findById(decoded.id).select("-password");
    if (!user) return res.status(401).json({ message: "User no longer exists" });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Not authorized, invalid or expired token" });
  }
};

const requireHospitalAdmin = (req, res, next) => {
  if (req.user.role !== "hospital_admin") {
    return res.status(403).json({ message: "Hospital administrator access required" });
  }
  next();
};

module.exports = { protect, requireHospitalAdmin };
