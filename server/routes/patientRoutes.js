const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  registerPatient,
  listPatients,
  getPatient,
  updatePatient,
  deletePatient,
  supportedDiseases,
} = require("../controllers/patientController");

router.use(protect);
router.get("/diseases/supported", supportedDiseases);
router.route("/").post(registerPatient).get(listPatients);
router.route("/:id").get(getPatient).put(updatePatient).delete(deletePatient);

module.exports = router;
