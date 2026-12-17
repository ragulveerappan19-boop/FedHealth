const express = require("express");
const router = express.Router();
const { registerHospital, registerDoctor, login, getMe } = require("../controllers/authController");
const { protect } = require("../middleware/auth");

router.post("/register-hospital", registerHospital);
router.post("/register-doctor", registerDoctor);
router.post("/login", login);
router.get("/me", protect, getMe);

module.exports = router;
