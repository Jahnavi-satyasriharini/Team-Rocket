import express from "express";
import { analyzeProject } from "../controllers/analysisController.js";

const router = express.Router();

// POST /api/analyze
router.post("/analyze", analyzeProject);

export default router;