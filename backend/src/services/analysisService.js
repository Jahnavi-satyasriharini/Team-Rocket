import { z } from "zod";
import { ai, geminiModel } from "../config/gemini.js";
import { buildAnalysisPrompt } from "../prompts/analysisPrompt.js";
import { analysisSchema } from "../schemas/analysisSchema.js";

export async function analyzeRequirements(title, requirements) {
  try {
    const prompt = buildAnalysisPrompt(title, requirements);

    const response = await ai.models.generateContent({
      model: geminiModel,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: z.toJSONSchema(analysisSchema),
      },
    });

    if (!response.text) {
      throw new Error("Gemini returned an empty response.");
    }

    let result;

    try {
      result = JSON.parse(response.text);
    } catch {
      throw new Error("Gemini returned invalid JSON.");
    }

    const validation = analysisSchema.safeParse(result);

    if (!validation.success) {
      throw new Error("Gemini returned an invalid response structure.");
    }

    return validation.data;

  } catch (error) {
    console.error("AI analysis error:", error.message);
    throw error;
  }
}