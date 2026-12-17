const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  trainLocal,
  aggregateGlobalModel,
  getGlobalModel,
  getRoundHistory,
  getLocalStatus,
  listParticipatingHospitals,
  getRoundReadiness,
} = require("../controllers/federatedController");

router.use(protect);
router.post("/train-local", trainLocal);
router.post("/aggregate", aggregateGlobalModel);
router.get("/global-model", getGlobalModel);
router.get("/history", getRoundHistory);
router.get("/local-status", getLocalStatus);
router.get("/hospitals", listParticipatingHospitals);
router.get("/round-readiness", getRoundReadiness);

module.exports = router;
