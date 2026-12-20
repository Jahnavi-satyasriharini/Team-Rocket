/**
 * Data contract shared between the BriefReady frontend and the backend API.
 *
 * Expected POST request body (to APP_CONFIG.analyzeUrl):
 * {
 *   title: string | null,
 *   requirements: string
 * }
 *
 * Expected JSON response body (top-level or nested inside `data`):
 * {
 *   originalRequest?: string,
 *   summary?: string,
 *   confirmed: Array<RequirementItem>,
 *   unclear: Array<RequirementItem>,
 *   missing: Array<MissingRequirementItem | string>,
 *   clarificationQuestions: Array<ClarificationQuestion | string>,
 *   deliverables: Array<DeliverableItem | string>
 * }
 *
 * All five arrays (`confirmed`, `unclear`, `missing`, `clarificationQuestions` or
 * `clarification_questions`, and `deliverables`) are required.
 * Every `confirmed` and `unclear` requirement must include a non-empty string `evidence`.
 * Snake_case alias `clarification_questions` is also accepted by the normalizer.
 */

/**
 * @typedef {Object} RequirementItem
 * @property {string} id
 * @property {string} title
 * @property {string} [details]
 * @property {string} [category]
 * @property {string} evidence
 * @property {string} [reason]
 */

/**
 * @typedef {Object} MissingRequirementItem
 * @property {string} id
 * @property {string} title
 * @property {string} [details]
 * @property {string} [category]
 * @property {string} [reason]
 */

/**
 * @typedef {Object} ClarificationQuestion
 * @property {string} id
 * @property {string} question
 * @property {string} [context]
 * @property {string} [priority]
 * @property {string} [relatedRequirementId]
 */

/**
 * @typedef {Object} DeliverableItem
 * @property {string} id
 * @property {string} title
 * @property {string} [description]
 * @property {string} [phase]
 * @property {boolean} [completed]
 */

/**
 * @typedef {Object} BriefAnalysisResult
 * @property {string} originalRequest
 * @property {string} summary
 * @property {RequirementItem[]} confirmed
 * @property {RequirementItem[]} unclear
 * @property {MissingRequirementItem[]} missing
 * @property {ClarificationQuestion[]} clarificationQuestions
 * @property {DeliverableItem[]} deliverables
 */

function toOptionalString(value) {
  return value != null ? String(value) : '';
}

/**
 * Returns true when `evidence` is a non-empty string with non-whitespace content.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function hasValidEvidence(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeRequirementList(items, prefix, { requireEvidence = false } = {}) {
  if (!Array.isArray(items)) return null;

  const normalized = [];

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];

    if (typeof item === 'string') {
      if (requireEvidence) {
        return null;
      }

      const text = item.trim();
      if (!text) continue;

      normalized.push({
        id: `${prefix}-${index}`,
        title: text,
        details: '',
        category: '',
        reason: '',
      });
      continue;
    }

    if (item && typeof item === 'object') {
      const title = String(item.title ?? item.text ?? item.label ?? '').trim();
      if (!title) continue;

      if (requireEvidence && !hasValidEvidence(item.evidence)) {
        return null;
      }

      const base = {
        id: String(item.id ?? `${prefix}-${index}`),
        title,
        details: item.details
          ? String(item.details)
          : item.description
            ? String(item.description)
            : '',
        category: toOptionalString(item.category),
      };

      if (requireEvidence) {
        normalized.push({
          ...base,
          evidence: item.evidence,
          reason: toOptionalString(item.reason),
        });
      } else {
        normalized.push({
          ...base,
          reason: toOptionalString(item.reason),
        });
      }
    }
  }

  return normalized;
}

function normalizeQuestions(items) {
  if (!Array.isArray(items)) return [];

  return items
    .map((item, index) => {
      if (typeof item === 'string') {
        const text = item.trim();
        if (!text) return null;
        return {
          id: `question-${index}`,
          question: text,
          context: '',
          priority: '',
          relatedRequirementId: '',
        };
      }

      if (item && typeof item === 'object') {
        const question = String(item.question ?? item.text ?? '').trim();
        if (!question) return null;
        return {
          id: String(item.id ?? `question-${index}`),
          question,
          context: item.context
            ? String(item.context)
            : item.reason
              ? String(item.reason)
              : '',
          priority: toOptionalString(item.priority),
          relatedRequirementId: toOptionalString(item.relatedRequirementId),
        };
      }

      return null;
    })
    .filter(Boolean);
}

function normalizeDeliverables(items) {
  if (!Array.isArray(items)) return [];

  return items
    .map((item, index) => {
      if (typeof item === 'string') {
        const text = item.trim();
        if (!text) return null;
        return {
          id: `deliverable-${index}`,
          title: text,
          description: '',
          phase: '',
          completed: false,
        };
      }

      if (item && typeof item === 'object') {
        const title = String(item.title ?? item.name ?? item.text ?? '').trim();
        if (!title) return null;
        return {
          id: String(item.id ?? `deliverable-${index}`),
          title,
          description: toOptionalString(item.description),
          phase: toOptionalString(item.phase),
          completed: Boolean(item.completed),
        };
      }

      return null;
    })
    .filter(Boolean);
}

/**
 * Normalizes a raw backend API payload into the structure expected by the UI.
 * Returns null if the payload is missing any required array (`confirmed`, `unclear`,
 * `missing`, `clarificationQuestions`/`clarification_questions`, `deliverables`)
 * or if any `confirmed`/`unclear` item lacks valid non-empty string `evidence`.
 *
 * @param {unknown} payload
 * @returns {BriefAnalysisResult | null}
 */
export function normalizeAnalysisResponse(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const data =
    payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? payload.data
      : payload;

  const rawQuestions =
    data.clarificationQuestions !== undefined
      ? data.clarificationQuestions
      : data.clarification_questions;

  const hasExpectedShape =
    Array.isArray(data.confirmed) &&
    Array.isArray(data.unclear) &&
    Array.isArray(data.missing) &&
    Array.isArray(rawQuestions) &&
    Array.isArray(data.deliverables);

  if (!hasExpectedShape) {
    return null;
  }

  const confirmed = normalizeRequirementList(data.confirmed, 'confirmed', {
    requireEvidence: true,
  });
  const unclear = normalizeRequirementList(data.unclear, 'unclear', {
    requireEvidence: true,
  });
  const missing = normalizeRequirementList(data.missing, 'missing', {
    requireEvidence: false,
  });

  if (!confirmed || !unclear || !missing) {
    return null;
  }

  return {
    originalRequest: toOptionalString(data.originalRequest),
    summary: toOptionalString(data.summary),
    confirmed,
    unclear,
    missing,
    clarificationQuestions: normalizeQuestions(rawQuestions),
    deliverables: normalizeDeliverables(data.deliverables),
  };
}
