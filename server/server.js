require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const patientRoutes = require("./routes/patientRoutes");
const analysisRoutes = require("./routes/analysisRoutes");
const federatedRoutes = require("./routes/federatedRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const knowledgeBaseRoutes = require("./routes/knowledgeBaseRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");

const app = express();

app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "FedHealth API", time: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/analysis", analysisRoutes);
app.use("/api/federated", federatedRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/knowledge-base", knowledgeBaseRoutes);
app.use("/api/chatbot", chatbotRoutes);

// Fallback 404
app.use((req, res) => res.status(404).json({ message: "Route not found" }));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: "Internal server error" });
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  app.listen(PORT, () => console.log(`[FedHealth] Server running on port ${PORT}`));
});
