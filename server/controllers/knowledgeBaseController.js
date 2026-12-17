const KnowledgeBase = require("../models/KnowledgeBase");

// @desc List all knowledge base entries (for reference/browsing)
// @route GET /api/knowledge-base
exports.listKnowledgeBase = async (req, res) => {
  try {
    const entries = await KnowledgeBase.find().sort({ disease: 1 });
    res.json(entries);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// @desc Get single disease entry
// @route GET /api/knowledge-base/:disease
exports.getKnowledgeBaseEntry = async (req, res) => {
  try {
    const entry = await KnowledgeBase.findOne({ disease: req.params.disease });
    if (!entry) return res.status(404).json({ message: "No knowledge base entry found for this disease" });
    res.json(entry);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
