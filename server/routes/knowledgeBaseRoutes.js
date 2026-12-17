const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const { listKnowledgeBase, getKnowledgeBaseEntry } = require("../controllers/knowledgeBaseController");

router.use(protect);
router.get("/", listKnowledgeBase);
router.get("/:disease", getKnowledgeBaseEntry);

module.exports = router;
