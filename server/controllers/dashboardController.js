const Patient = require("../models/Patient");
const ClinicalAnalysis = require("../models/ClinicalAnalysis");
const GlobalModel = require("../models/GlobalModel");
const Hospital = require("../models/Hospital");

// @desc Clinical Decision Support Dashboard summary data for the logged-in doctor's hospital
// @route GET /api/dashboard/summary
exports.getDashboardSummary = async (req, res) => {
  try {
    const hospitalId = req.user.hospital;

    const [totalPatients, totalAnalyses, latestGlobal, hospital, recentAnalyses] = await Promise.all([
      Patient.countDocuments({ hospital: hospitalId }),
      ClinicalAnalysis.countDocuments({ hospital: hospitalId }),
      GlobalModel.findOne().sort({ round: -1 }),
      Hospital.findById(hospitalId),
      ClinicalAnalysis.find({ hospital: hospitalId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate("patient", "name age gender"),
    ]);

    const diseaseBreakdownAgg = await ClinicalAnalysis.aggregate([
      { $match: { hospital: hospital._id } },
      { $group: { _id: "$prediction.predictedDisease", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    res.json({
      hospital,
      totalPatients,
      totalAnalyses,
      currentGlobalModelRound: latestGlobal ? latestGlobal.round : 0,
      globalModelLastAggregated: latestGlobal ? latestGlobal.lastAggregated : null,
      diseaseBreakdown: diseaseBreakdownAgg.map((d) => ({ disease: d._id || "Unclassified", count: d.count })),
      recentAnalyses,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
