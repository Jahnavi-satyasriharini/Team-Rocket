import { analyzeRequirements } from "../services/analysisService.js";

export async function analyzeProject(req, res) {
  try {
    const { title = null, requirements } = req.body;

    // Validate the incoming request
    if (
      (title !== null && typeof title !== "string") ||
      typeof requirements !== "string" ||
      !requirements.trim()
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_INPUT",
        message: "A valid project description is required.",
      });
    }

    // Send the project details to the AI service
    const result = await analyzeRequirements(
      title?.trim() || null,
      requirements.trim()
    );

    // Send the structured analysis to the frontend
    return res.status(200).json({
      success: true,
      data: result,
    });

  } catch (error) {
    console.error("Analysis controller error:", error.message);

    return res.status(500).json({
      success: false,
      code: "ANALYSIS_FAILED",
      message: "Unable to analyse the project request. Please try again.",
    });
  }
}