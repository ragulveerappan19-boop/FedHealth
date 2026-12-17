const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  analysePatientCase,
  getAnalysesForPatient,
  getAnalysisById,
} = require("../controllers/analysisController");

router.use(protect);
router.post("/:patientId", analysePatientCase);
router.get("/patient/:patientId", getAnalysesForPatient);
router.get("/:id", getAnalysisById);

module.exports = router;
