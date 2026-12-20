/**
 * Data contract shared between the BriefReady frontend and the future backend API.
 *
 * Expected POST request body (to APP_CONFIG.analyzeUrl):
 * {
 *   title: string | null,
 *   requirements: string
 * }
 *
 * Expected JSON response body:
 * {
 *   confirmed: Array<RequirementItem | string>,
 *   unclear: Array<RequirementItem | string>,
 *   missing: Array<RequirementItem | string>,
 *   clarificationQuestions: Array<ClarificationQuestion | string>,
 *   deliverables: Array<DeliverableItem | string>
 * }
 *
 * Snake_case keys (clarification_questions) are also accepted by the normalizer.
 */

/**
 * @typedef {Object} RequirementItem
 * @property {string} id
 * @property {string} title
 * @property {string} [details]
 * @property {string} [category]
 */

/**
 * @typedef {Object} ClarificationQuestion
 * @property {string} id
 * @property {string} question
 * @property {string} [context]
 * @property {string} [priority]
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
 * @property {RequirementItem[]} confirmed
 * @property {RequirementItem[]} unclear
 * @property {RequirementItem[]} missing
 * @property {ClarificationQuestion[]} clarificationQuestions
 * @property {DeliverableItem[]} deliverables
 */

function normalizeRequirementList(items, prefix) {
  if (!Array.isArray(items)) return [];

  return items
    .map((item, index) => {
      if (typeof item === 'string') {
        const text = item.trim();
        if (!text) return null;
        return { id: `${prefix}-${index}`, title: text, details: '', category: '' };
      }

      if (item && typeof item === 'object') {
        const title = String(item.title ?? item.text ?? item.label ?? '').trim();
        if (!title) return null;
        return {
          id: String(item.id ?? `${prefix}-${index}`),
          title,
          details: item.details ? String(item.details) : item.description ? String(item.description) : '',
          category: item.category ? String(item.category) : '',
        };
      }

      return null;
    })
    .filter(Boolean);
}

function normalizeQuestions(items) {
  if (!Array.isArray(items)) return [];

  return items
    .map((item, index) => {
      if (typeof item === 'string') {
        const text = item.trim();
        if (!text) return null;
        return { id: `question-${index}`, question: text, context: '', priority: '' };
      }

      if (item && typeof item === 'object') {
        const question = String(item.question ?? item.text ?? '').trim();
        if (!question) return null;
        return {
          id: String(item.id ?? `question-${index}`),
          question,
          context: item.context ? String(item.context) : item.reason ? String(item.reason) : '',
          priority: item.priority ? String(item.priority) : '',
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
          description: item.description ? String(item.description) : '',
          phase: item.phase ? String(item.phase) : '',
          completed: Boolean(item.completed),
        };
      }

      return null;
    })
    .filter(Boolean);
}

/**
 * Normalizes a raw backend API payload into the structure expected by the UI.
 * Returns null if the payload is not an object containing at least one expected key.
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

  const expectedKeys = [
    'confirmed',
    'unclear',
    'missing',
    'clarificationQuestions',
    'clarification_questions',
    'deliverables',
  ];

  const hasExpectedShape = expectedKeys.some((key) => Array.isArray(data[key]));
  if (!hasExpectedShape) {
    return null;
  }

  return {
    confirmed: normalizeRequirementList(data.confirmed, 'confirmed'),
    unclear: normalizeRequirementList(data.unclear, 'unclear'),
    missing: normalizeRequirementList(data.missing, 'missing'),
    clarificationQuestions: normalizeQuestions(
      data.clarificationQuestions ?? data.clarification_questions
    ),
    deliverables: normalizeDeliverables(data.deliverables),
  };
}
