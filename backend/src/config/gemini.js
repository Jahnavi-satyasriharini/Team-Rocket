import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is missing from the .env file");
}

if (!model) {
  throw new Error("GEMINI_MODEL is missing from the .env file");
}

export const ai = new GoogleGenAI({
  apiKey: apiKey,
});

export const geminiModel = model;