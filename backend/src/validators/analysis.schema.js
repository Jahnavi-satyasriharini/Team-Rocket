import { z } from 'zod';
import { env } from '../config/env.js';

export const analyzeRequestSchema = z.object({
  title: z
    .union([z.string(), z.null()])
    .optional()
    .transform((value) => {
      if (value === undefined || value === null) return null;
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .refine(
      (value) => value === null || value.length <= env.limits.titleMaxLength,
      `Project title must be ${env.limits.titleMaxLength} characters or fewer.`
    ),
  requirements: z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? 'Project requirements are required.'
          : 'Project requirements must be a string.',
    })
    .refine((value) => value.trim().length > 0, {
      message: 'Project requirements cannot be empty or whitespace only.',
    })
    .refine((value) => value.length <= env.limits.requirementsMaxLength, {
      message: `Project requirements must be ${env.limits.requirementsMaxLength} characters or fewer.`,
    }),
});

export const confirmedRequirementSchema = z
  .object({
    id: z.string().trim().min(1, 'Confirmed requirement id is required.'),
    title: z.string().trim().min(1, 'Confirmed requirement title is required.'),
    details: z.string().trim().default(''),
    category: z.string().trim().default(''),
    evidence: z
      .string({
        error: 'Confirmed requirement evidence is required.',
      })
      .refine((value) => value.trim().length > 0, {
        message: 'Confirmed requirement evidence must be non-empty.',
      }),
  })
  .strict();

export const unclearRequirementSchema = z
  .object({
    id: z.string().trim().min(1, 'Unclear requirement id is required.'),
    title: z.string().trim().min(1, 'Unclear requirement title is required.'),
    details: z.string().trim().default(''),
    category: z.string().trim().default(''),
    evidence: z
      .string({
        error: 'Unclear requirement evidence is required.',
      })
      .refine((value) => value.trim().length > 0, {
        message: 'Unclear requirement evidence must be non-empty.',
      }),
    reason: z
      .string({
        error: 'Unclear requirement reason is required.',
      })
      .trim()
      .min(1, 'Unclear requirement reason must be non-empty.'),
  })
  .strict();

export const missingRequirementSchema = z
  .object({
    id: z.string().trim().min(1, 'Missing requirement id is required.'),
    title: z.string().trim().min(1, 'Missing requirement title is required.'),
    details: z.string().trim().default(''),
    category: z.string().trim().default(''),
    reason: z
      .string({
        error: 'Missing requirement reason is required.',
      })
      .trim()
      .min(1, 'Missing requirement reason must be non-empty.'),
  })
  .strict();

export const prioritySchema = z.enum(['High', 'Medium', 'Low']);

export const clarificationQuestionSchema = z
  .object({
    id: z.string().trim().min(1, 'Clarification question id is required.'),
    question: z.string().trim().min(1, 'Clarification question text is required.'),
    context: z.string().trim().default(''),
    priority: prioritySchema,
    relatedRequirementId: z.string().trim().default(''),
  })
  .strict();

export const deliverableSchema = z
  .object({
    id: z.string().trim().min(1, 'Deliverable id is required.'),
    title: z.string().trim().min(1, 'Deliverable title is required.'),
    description: z.string().trim().default(''),
    phase: z.string().trim().default(''),
    completed: z.boolean(),
  })
  .strict();

export const aiAnalysisOutputSchema = z
  .object({
    summary: z.string().trim().max(5000).default(''),
    confirmed: z.array(confirmedRequirementSchema).max(env.limits.maxArrayItems),
    unclear: z.array(unclearRequirementSchema).max(env.limits.maxArrayItems),
    missing: z.array(missingRequirementSchema).max(env.limits.maxArrayItems),
    clarificationQuestions: z
      .array(clarificationQuestionSchema)
      .max(env.limits.maxArrayItems),
    deliverables: z.array(deliverableSchema).max(env.limits.maxArrayItems),
  })
  .strict();
