import { aiAnalysisOutputSchema } from '../validators/analysis.schema.js';

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function tryParseJsonObject(text) {
  try {
    const parsed = JSON.parse(text);
    return isPlainObject(parsed) ? text : null;
  } catch {
    return null;
  }
}

/**
 * Scans `text` for a string-aware balanced JSON object (`{ ... }`) starting at `startIndex`.
 * Returns the candidate slice when balanced, or null if unmatched.
 */
function scanBalancedObject(text, startIndex) {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIndex; i < text.length; i += 1) {
    const ch = text[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(startIndex, i + 1);
      }
    }
  }

  return null;
}

/**
 * Attempts to extract a JSON object string from an LLM text response.
 * Handles raw JSON, UTF-8 BOMs, fenced ```json ... ``` blocks (including brief
 * surrounding prose), and a single JSON object wrapped in explanatory text.
 */
export function extractJsonString(rawText) {
  if (typeof rawText !== 'string') {
    return null;
  }

  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }

  // Try any fenced code blocks (even when surrounded by brief prose)
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)\s*```/gi;
  let fenceMatch;
  while ((fenceMatch = fenceRegex.exec(trimmed)) !== null) {
    const inner = (fenceMatch[1] || '').trim();
    if (inner.startsWith('{') && inner.endsWith('}')) {
      const valid = tryParseJsonObject(inner);
      if (valid) {
        return valid;
      }
    }
  }

  // Fall back to finding a string-aware balanced JSON object inside surrounding prose
  let searchFrom = 0;
  while (searchFrom < trimmed.length) {
    const openIndex = trimmed.indexOf('{', searchFrom);
    if (openIndex === -1) {
      break;
    }
    const candidate = scanBalancedObject(trimmed, openIndex);
    if (candidate) {
      const valid = tryParseJsonObject(candidate);
      if (valid) {
        return valid;
      }
      searchFrom = openIndex + candidate.length;
    } else {
      break;
    }
  }

  return null;
}

/**
 * Normalizes a label/title for duplicate detection (case-insensitive, collapsed whitespace).
 */
function normalizeKey(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Normalizes a question string to catch near-duplicates differing only by trailing punctuation/spacing.
 */
function normalizeQuestionKey(value) {
  return normalizeKey(value).replace(/[?.!]+$/g, '').trim();
}

/**
 * Ensures evidence quotes are substantive rather than single punctuation or whitespace fragments.
 */
function isSubstantiveEvidence(value) {
  const trimmed = value.trim();
  return trimmed.length >= 2 && /[a-z0-9]/i.test(trimmed);
}

/**
 * Matches `evidence` against `originalRequest` and returns the exact substring
 * from `originalRequest` when matched, or null if unsupported.
 *
 * Strategy:
 * 1. Exact substring match (preferred, zero ambiguity).
 * 2. Case-sensitive whitespace-collapsed match that maps back to the exact original span
 *    (handles CRLF/LF and repeated spaces cleanly).
 * 3. Reject anything else so fabricated or paraphrased evidence is never accepted.
 */
export function findVerbatimEvidenceSpan(originalRequest, evidence) {
  if (typeof originalRequest !== 'string' || typeof evidence !== 'string') {
    return null;
  }

  const trimmedEvidence = evidence.trim();
  if (!isSubstantiveEvidence(trimmedEvidence)) {
    return null;
  }

  // 1. Exact substring match
  const exactIndex = originalRequest.indexOf(trimmedEvidence);
  if (exactIndex !== -1) {
    return originalRequest.slice(exactIndex, exactIndex + trimmedEvidence.length);
  }

  // 2. Whitespace-normalized match mapped back to original character offsets
  const tokens = trimmedEvidence.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return null;
  }

  const escapedTokens = tokens.map((token) =>
    token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  const pattern = new RegExp(escapedTokens.join('\\s+'));
  const match = originalRequest.match(pattern);
  if (match && match[0]) {
    return match[0];
  }

  return null;
}

function checkDuplicateIds(items, label, errors) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.id)) {
      errors.push(`Duplicate ID "${item.id}" found in ${label}.`);
    }
    seen.add(item.id);
  }
}

function checkDuplicateTitles(items, label, errors) {
  const seen = new Set();
  for (const item of items) {
    const key = normalizeKey(item.title);
    if (!key) continue;
    if (seen.has(key)) {
      errors.push(`Duplicate title "${item.title}" found in ${label}.`);
    }
    seen.add(key);
  }
}

const MISSING_OR_ASSUMPTION_PATTERN =
  /\b(not specified|not mentioned|not provided|not defined|not stated|not clarified|missing from|no preference|unspecified|unknown requirement|to be determined|to be decided|to be confirmed|to be announced|tbd|tba|did not mention|didn't mention|did not specify|didn't specify|assumed|assuming|assumption)\b/i;

/**
 * Strictly validates raw LLM output against the BriefReady contract and
 * hallucination-prevention rules.
 *
 * @param {unknown} rawOutput - Raw string or parsed object returned by the LLM adapter
 * @param {string} originalRequest - Exact original user-submitted requirements text
 * @returns {{ valid: true, data: object } | { valid: false, errors: string[] }}
 */
export function validateAnalysisOutput(rawOutput, originalRequest) {
  const errors = [];
  let parsed = rawOutput;

  if (typeof rawOutput === 'string') {
    const jsonText = extractJsonString(rawOutput);
    if (!jsonText) {
      return {
        valid: false,
        errors: ['AI output is not a valid JSON object.'],
      };
    }

    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return {
        valid: false,
        errors: ['AI output contains malformed JSON.'],
      };
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      errors: ['AI output must be a JSON object.'],
    };
  }

  const zodResult = aiAnalysisOutputSchema.safeParse(parsed);
  if (!zodResult.success) {
    for (const issue of zodResult.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
      errors.push(`${path}: ${issue.message}`);
    }
    return { valid: false, errors };
  }

  const candidate = zodResult.data;

  // 0. Require a non-empty summary while preserving the existing Zod schema
  if (!candidate.summary || !candidate.summary.trim()) {
    errors.push('summary: Project summary must be non-empty.');
  }

  // 1. Validate unique IDs within each array
  checkDuplicateIds(candidate.confirmed, 'confirmed', errors);
  checkDuplicateIds(candidate.unclear, 'unclear', errors);
  checkDuplicateIds(candidate.missing, 'missing', errors);
  checkDuplicateIds(candidate.clarificationQuestions, 'clarificationQuestions', errors);
  checkDuplicateIds(candidate.deliverables, 'deliverables', errors);

  // 2. Validate duplicate normalized titles within each array
  checkDuplicateTitles(candidate.confirmed, 'confirmed', errors);
  checkDuplicateTitles(candidate.unclear, 'unclear', errors);
  checkDuplicateTitles(candidate.missing, 'missing', errors);
  checkDuplicateTitles(candidate.deliverables, 'deliverables', errors);

  // 3. Validate requirement IDs are unique across confirmed/unclear/missing
  const requirementIds = new Set();
  for (const [groupName, list] of [
    ['confirmed', candidate.confirmed],
    ['unclear', candidate.unclear],
    ['missing', candidate.missing],
  ]) {
    for (const item of list) {
      if (requirementIds.has(item.id)) {
        errors.push(
          `Requirement ID "${item.id}" in ${groupName} collides with another requirement group.`
        );
      }
      requirementIds.add(item.id);
    }
  }

  // 4. Verify confirmed evidence is substantive & verbatim in originalRequest and not a missing/assumed item
  const missingTitles = new Set(candidate.missing.map((item) => normalizeKey(item.title)));
  const confirmedTitles = new Set(
    candidate.confirmed.map((item) => normalizeKey(item.title)).filter(Boolean)
  );

  const verifiedConfirmed = candidate.confirmed.map((item, index) => {
    const matchedEvidence = findVerbatimEvidenceSpan(originalRequest, item.evidence);
    if (!matchedEvidence) {
      errors.push(
        `confirmed[${index}] (${item.id}) evidence was not found verbatim in the original request (or is not substantive).`
      );
    }

    if (missingTitles.has(normalizeKey(item.title))) {
      errors.push(
        `confirmed[${index}] (${item.id}) duplicates a missing requirement title "${item.title}".`
      );
    }

    if (MISSING_OR_ASSUMPTION_PATTERN.test(item.title)) {
      errors.push(
        `confirmed[${index}] (${item.id}) title appears to describe a missing, TBD, or assumed requirement instead of a confirmed requirement.`
      );
    }

    if (MISSING_OR_ASSUMPTION_PATTERN.test(item.details)) {
      errors.push(
        `confirmed[${index}] (${item.id}) appears to describe a missing or assumed requirement instead of a confirmed requirement.`
      );
    }

    return {
      id: item.id,
      title: item.title,
      details: item.details,
      category: item.category,
      evidence: matchedEvidence ?? item.evidence,
    };
  });

  // 5. Verify unclear evidence is substantive & verbatim in originalRequest and not colliding with confirmed or missing titles
  const verifiedUnclear = candidate.unclear.map((item, index) => {
    const matchedEvidence = findVerbatimEvidenceSpan(originalRequest, item.evidence);
    if (!matchedEvidence) {
      errors.push(
        `unclear[${index}] (${item.id}) evidence was not found verbatim in the original request (or is not substantive).`
      );
    }

    const normalizedTitle = normalizeKey(item.title);
    if (confirmedTitles.has(normalizedTitle)) {
      errors.push(
        `unclear[${index}] (${item.id}) duplicates a confirmed requirement title "${item.title}".`
      );
    }

    if (missingTitles.has(normalizedTitle)) {
      errors.push(
        `unclear[${index}] (${item.id}) duplicates a missing requirement title "${item.title}".`
      );
    }

    return {
      id: item.id,
      title: item.title,
      details: item.details,
      category: item.category,
      evidence: matchedEvidence ?? item.evidence,
      reason: item.reason,
    };
  });

  // 6. Validate clarificationQuestions relatedRequirementId references & near-duplicate questions
  const seenQuestions = new Set();
  for (let index = 0; index < candidate.clarificationQuestions.length; index += 1) {
    const q = candidate.clarificationQuestions[index];
    const normalizedQuestion = normalizeQuestionKey(q.question);
    if (seenQuestions.has(normalizedQuestion)) {
      errors.push(
        `clarificationQuestions[${index}] (${q.id}) is a duplicate question.`
      );
    }
    seenQuestions.add(normalizedQuestion);

    if (q.relatedRequirementId && !requirementIds.has(q.relatedRequirementId)) {
      errors.push(
        `clarificationQuestions[${index}] (${q.id}) references unknown relatedRequirementId "${q.relatedRequirementId}".`
      );
    }
  }

  // 7. Validate deliverables completed flag is false initially on fresh analysis
  for (let index = 0; index < candidate.deliverables.length; index += 1) {
    const d = candidate.deliverables[index];
    if (d.completed !== false) {
      errors.push(
        `deliverables[${index}] (${d.id}) must have completed set to false in initial analysis output.`
      );
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      originalRequest,
      summary: candidate.summary,
      confirmed: verifiedConfirmed,
      unclear: verifiedUnclear,
      missing: candidate.missing.map((item) => ({
        id: item.id,
        title: item.title,
        details: item.details,
        category: item.category,
        reason: item.reason,
      })),
      clarificationQuestions: candidate.clarificationQuestions.map((item) => ({
        id: item.id,
        question: item.question,
        context: item.context,
        priority: item.priority,
        relatedRequirementId: item.relatedRequirementId,
      })),
      deliverables: candidate.deliverables.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        phase: item.phase,
        completed: false,
      })),
    },
  };
}
