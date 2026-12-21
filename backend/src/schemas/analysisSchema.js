import { z } from "zod";

const confirmedSchema = z.object({
  id: z.string(),
  title: z.string(),
  details: z.string(),
  category: z.string(),
  evidence: z.string(),
});

const unclearSchema = z.object({
  id: z.string(),
  title: z.string(),
  details: z.string(),
  category: z.string(),
  evidence: z.string(),
  reason: z.string(),
});

const missingSchema = z.object({
  id: z.string(),
  title: z.string(),
  details: z.string(),
  category: z.string(),
  reason: z.string(),
});

const clarificationQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  context: z.string(),
  priority: z.enum(["High", "Medium", "Low"]),
  relatedRequirementId: z.string().nullable(),
});

const deliverableSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  phase: z.string(),
  completed: z.boolean(),
});

export const analysisSchema = z.object({
  originalRequest: z.string(),
  summary: z.string(),
  confirmed: z.array(confirmedSchema),
  unclear: z.array(unclearSchema),
  missing: z.array(missingSchema),
  clarificationQuestions: z.array(clarificationQuestionSchema),
  deliverables: z.array(deliverableSchema),
});