const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const { askChatbot, getChatbotStatus, listAvailableModels } = require("../controllers/chatbotController");

router.use(protect);
router.get("/status", getChatbotStatus);
router.get("/models", listAvailableModels);
router.post("/ask", askChatbot);

module.exports = router;
