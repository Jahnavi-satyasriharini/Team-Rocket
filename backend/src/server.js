import "dotenv/config";
import express from "express";
import cors from "cors";
import analysisRoutes from "./routes/analysisRoutes.js";

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "BriefReady backend is running!",
  });
});

// API routes
app.use("/api", analysisRoutes);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found.",
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`BriefReady backend running on port ${PORT}`);
});