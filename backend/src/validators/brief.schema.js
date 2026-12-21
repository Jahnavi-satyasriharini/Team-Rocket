import { z } from 'zod';
import { env } from '../config/env.js';
import {
  clarificationQuestionSchema,
  confirmedRequirementSchema,
  deliverableSchema,
  missingRequirementSchema,
  unclearRequirementSchema,
} from './analysis.schema.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const briefIdParamSchema = z.object({
  id: z.string().trim().regex(objectIdRegex, 'Invalid brief ID format.'),
});

const optionalTitleSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .refine(
    (value) => value === undefined || value === null || value.length <= env.limits.titleMaxLength,
    `Project title must be ${env.limits.titleMaxLength} characters or fewer.`
  );

// Allow user edits to keep missing items flexible while preserving agreed field names.
const briefConfirmedItemSchema = confirmedRequirementSchema;
const briefUnclearItemSchema = unclearRequirementSchema.extend({
  reason: z.string().trim().default(''),
});
const briefMissingItemSchema = missingRequirementSchema.extend({
  reason: z.string().trim().default(''),
});

export const createBriefSchema = z.object({
  title: optionalTitleSchema,
  originalRequest: z
    .string({
      error: (issue) =>
        issue.input === undefined
          ? 'originalRequest is required to save a brief.'
          : 'originalRequest must be a string.',
    })
    .refine((value) => value.trim().length > 0, {
      message: 'originalRequest cannot be empty.',
    })
    .refine((value) => value.length <= env.limits.requirementsMaxLength, {
      message: `originalRequest must be ${env.limits.requirementsMaxLength} characters or fewer.`,
    }),
  summary: z.string().trim().max(5000).optional().default(''),
  confirmed: z.array(briefConfirmedItemSchema).max(env.limits.maxArrayItems).default([]),
  unclear: z.array(briefUnclearItemSchema).max(env.limits.maxArrayItems).default([]),
  missing: z.array(briefMissingItemSchema).max(env.limits.maxArrayItems).default([]),
  clarificationQuestions: z
    .array(clarificationQuestionSchema)
    .max(env.limits.maxArrayItems)
    .default([]),
  deliverables: z.array(deliverableSchema).max(env.limits.maxArrayItems).default([]),
  finalBrief: z
    .string()
    .max(env.limits.finalBriefMaxLength)
    .optional()
    .default(''),
});

export const updateBriefSchema = z
  .object({
    title: optionalTitleSchema,
    summary: z.string().trim().max(5000).optional(),
    confirmed: z.array(briefConfirmedItemSchema).max(env.limits.maxArrayItems).optional(),
    unclear: z.array(briefUnclearItemSchema).max(env.limits.maxArrayItems).optional(),
    missing: z.array(briefMissingItemSchema).max(env.limits.maxArrayItems).optional(),
    clarificationQuestions: z
      .array(clarificationQuestionSchema)
      .max(env.limits.maxArrayItems)
      .optional(),
    deliverables: z.array(deliverableSchema).max(env.limits.maxArrayItems).optional(),
    finalBrief: z.string().max(env.limits.finalBriefMaxLength).optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one editable field must be provided to update a brief.',
  });

export const listBriefsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  search: z.string().trim().max(120).optional().default(''),
});
