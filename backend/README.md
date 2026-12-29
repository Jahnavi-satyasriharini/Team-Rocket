# BriefReady Backend

Production-ready Node.js & Express backend for **BriefReady** (CodeWarriors India 2026 National Hackathon). Provides AI-powered project requirement analysis with strict anti-hallucination validation and MongoDB persistence for project briefs.

## Architecture Overview

- **Backend responsibilities**: Request validation, prompt construction, configurable LLM provider calls, strict JSON schema + verbatim evidence validation (with controlled retries), rate limiting, security headers, CORS, centralized error handling, and MongoDB CRUD for project briefs.
- **Frontend responsibilities** (`../frontend`): User input workspace, live counters, status feedback, Confirmed/Unclear/Missing triage board, Clarification Questions, Deliverables Checklist (completion toggles persisted to a saved brief via `PATCH`), project-title editing for a saved brief, formatted copying, and a Saved Briefs section to list, search, reopen, and delete previously saved briefs.
- **AI module responsibilities** (`src/services/prompt.service.js`, `src/services/ai.service.js`): Isolated system/user prompts and pluggable provider adapter so AI teammates can iterate on prompts or switch providers without modifying controllers.

## Technology Stack

- Node.js (ES Modules, `>=20.19.0`)
- Express.js
- MongoDB & Mongoose
- Zod (request and AI output validation)
- Configurable LLM REST adapter (`openai`, `gemini`, `anthropic`, `openai-compatible`)
- Helmet, CORS, `express-rate-limit`, `dotenv`
- Node built-in test runner (`node --test`) + Supertest

## Folder Structure

```text
backend/
  src/
    config/
      database.js        # MongoDB connection, safe status & redacted logging
      env.js             # Typed environment configuration
    controllers/
      analysis.controller.js
      brief.controller.js
      health.controller.js
    middleware/
      error.middleware.js
      rateLimit.middleware.js
      requestContext.middleware.js # X-Request-Id propagation + structured request logging
      validate.middleware.js
    models/
      Brief.js           # Mongoose schema with embedded subdocuments & indexes
    routes/
      analysis.routes.js
      brief.routes.js
      health.routes.js
    services/
      ai.service.js      # Configurable LLM adapter (incl. Gemini responseJsonSchema sanitisation)
      analysis.service.js # Analysis orchestration + retry loop
      brief.service.js   # MongoDB CRUD with immutable originalRequest
      prompt.service.js  # Isolated prompt templates + injection protection
      validation.service.js # Zod + verbatim evidence anti-hallucination layer
    utils/
      apiResponse.js
      appError.js
      logger.js
    validators/
      analysis.schema.js # AI output schema (backend-enforced bounds, incl. 100-item caps)
      brief.schema.js    # Brief create/update/list request schemas
    app.js
    server.js
  scripts/
    benchmark.js         # Local benchmark with mocked AI and in-memory store
    verify-live.js       # Live verification of AI + MongoDB configuration
  tests/
    ai-qa.suite.test.js
    ai.gemini.test.js
    ai.reliability-budget.test.js
    analysis.api.test.js
    briefs.api.test.js
    frontend.briefApi.test.js
    integration.contract.test.js
    prompt.test.js
    reliability.test.js
    security.test.js
    validation.test.js
  .env.example
  .gitignore
  package.json
  README.md
```

## Setup & Installation

```bash
cd backend
npm install
cp .env.example .env
```

### Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | HTTP server port |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `MONGODB_URI` | For `/api/briefs` | `""` | MongoDB Atlas or local MongoDB connection string |
| `FRONTEND_URL` | No | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `LLM_PROVIDER` | For `/api/analyze` | `""` | `openai`, `gemini`, `anthropic`, or `openai-compatible` |
| `LLM_API_KEY` | For `/api/analyze` | `""` | API key for the selected LLM provider (backend only) |
| `LLM_MODEL` | No | Code fallback per provider (`gemini` → `gemini-2.0-flash`, `openai`/`openai-compatible` → `gpt-4o-mini`, `anthropic` → `claude-3-5-sonnet-latest`) | Model override; when set, it replaces the code fallback (e.g. `gemini-2.0-flash`, `gpt-4o-mini`) |
| `LLM_BASE_URL` | For `openai-compatible` | Provider default | Custom base URL for OpenAI-compatible endpoints |
| `LLM_TIMEOUT_MS` | No | `60000` | Per-attempt upstream AI request timeout in ms; full JSON analyses can take 20–60s on some providers |
| `LLM_TOTAL_BUDGET_MS` | No | `110000` (capped at `115000`) | Overall deadline across all validation and transient retries for one analysis |
| `LLM_MAX_RETRIES` | No | `2` | Controlled retry attempts on AI validation failure (0–3) |
| `LLM_PROVIDER_MAX_RETRIES` | No | `2` | Retries for transient upstream errors like 429/503 (0–3) |
| `LLM_BACKOFF_BASE_MS` | No | `400` | Base delay for exponential backoff with jitter between provider retries |
| `LLM_MAX_CONCURRENCY` | No | `5` | Maximum concurrent AI provider calls |
| `LLM_MAX_QUEUE` | No | `10` | Maximum queued AI calls waiting for a concurrency slot |
| `LLM_CIRCUIT_FAILURE_THRESHOLD` | No | `5` | Consecutive provider failures before the circuit breaker opens |
| `LLM_CIRCUIT_RESET_MS` | No | `30000` | Circuit breaker cooldown before trying again |
| `TRUST_PROXY` | No | `1` in prod / `false` in dev | Express proxy trust setting for accurate rate-limit client IPs |
| `METRICS_API_KEY` | No | `""` | Enables protected `GET /api/health/details` when set |
| `MONGO_MAX_POOL_SIZE` | No | `10` | Mongoose connection pool maximum |
| `MONGO_MIN_POOL_SIZE` | No | `1` | Mongoose connection pool minimum |
| `MONGO_MAX_IDLE_MS` | No | `30000` | Maximum idle time for pooled connections |
| `MONGO_QUERY_TIMEOUT_MS` | No | `5000` | `maxTimeMS` applied to brief queries |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` (15 minutes) | Rate-limit window for `/api` |
| `RATE_LIMIT_MAX_REQUESTS` | No | `100` | General requests per window per IP |
| `ANALYZE_RATE_LIMIT_MAX_REQUESTS` | No | `20` | `POST /api/analyze` requests per window per IP |

> **Gemini Configuration Note**: Configure Gemini via `LLM_PROVIDER=gemini`, `LLM_API_KEY`, and `LLM_MODEL`. Legacy `GEMINI_API_KEY` / `GEMINI_MODEL` variables are not used by this backend.

### Gemini Integration & Schema Sanitisation

For `LLM_PROVIDER=gemini`, `ai.service.js` calls `${LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta"}/models/${model}:generateContent` with header `x-goog-api-key`, the `systemInstruction` prompt, and a `generationConfig` containing `temperature: 0.1`, `responseMimeType: "application/json"`, `responseJsonSchema`, and `maxOutputTokens` (`GEMINI_MAX_OUTPUT_TOKENS`, 8192).

`buildGeminiResponseJsonSchema()` converts `aiAnalysisOutputSchema` (in `src/validators/analysis.schema.js`) to JSON Schema and passes it through `sanitizeJsonSchemaForGemini()`, which recursively removes `$schema`, `default`, and the length-bound keywords `maxItems`, `minItems`, `minLength`, and `maxLength`. These length bounds greatly increased the schema's complexity and could exceed the state limit of Gemini's constrained-decoding serving (`400 INVALID_ARGUMENT: too many states for serving`). The removed bounds remain fully enforced by backend validation, so the output contract is unchanged. (Other providers do not receive a schema: OpenAI/OpenAI-compatible use `response_format: { type: "json_object" }`, and Anthropic sends no schema.)

> **Security Note**: Never commit `.env`. API keys and database URIs are never sent to the frontend or written to logs.

### MongoDB Setup

1. Create a MongoDB Atlas cluster (or run MongoDB locally).
2. Add your IP to the Atlas Network Access list.
3. Copy the connection string into `MONGODB_URI` in `backend/.env`.
4. If `MONGODB_URI` is omitted, the server still starts cleanly, `/api/health` reports `database.connected: false`, and `/api/briefs` returns `503 DATABASE_UNAVAILABLE`.

### Authentication & Ownership Limitation

User authentication is **not implemented** in the current demo: there are no accounts, login, or per-user ownership. All `/api/briefs` endpoints operate on a single shared collection, so anyone who can reach the API can list, modify, or delete saved briefs — do not store private or sensitive project data. Before multi-user production deployment, add auth middleware (e.g., JWT/session), associate each `Brief` with an `ownerId`, and scope queries and mutations to `req.user.id`.

## Running the Server

```bash
# Development (auto-reload)
npm run dev

# Production
npm start
```

Server listens on `http://localhost:5000` by default.

## API Endpoints

### `GET /api/health`
Returns service status, MongoDB connectivity, and whether an AI provider is configured (no secrets exposed).

### `POST /api/analyze`
Analyzes raw project requirements via the configured LLM provider with strict Zod + verbatim evidence validation.

**Request:**
```json
{
  "title": "Portfolio Website",
  "requirements": "Create a modern portfolio website with three sections and finish ASAP."
}
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "originalRequest": "Create a modern portfolio website with three sections and finish ASAP.",
    "summary": "A portfolio website with three sections is requested.",
    "confirmed": [
      {
        "id": "R1",
        "title": "Portfolio website",
        "details": "A portfolio website is explicitly requested.",
        "category": "Website",
        "evidence": "Create a modern portfolio website"
      }
    ],
    "unclear": [
      {
        "id": "R2",
        "title": "Modern design",
        "details": "The requested design style needs clarification.",
        "category": "Design",
        "evidence": "modern",
        "reason": "The preferred visual style is not defined."
      }
    ],
    "missing": [
      {
        "id": "R3",
        "title": "Colour scheme",
        "details": "The preferred colour scheme is not specified.",
        "category": "Design",
        "reason": "No colour preference was provided."
      }
    ],
    "clarificationQuestions": [
      {
        "id": "Q1",
        "question": "What colour scheme would you prefer?",
        "context": "The colour scheme was not specified.",
        "priority": "High",
        "relatedRequirementId": "R3"
      }
    ],
    "deliverables": [
      {
        "id": "D1",
        "title": "Portfolio website",
        "description": "A website containing the three requested sections.",
        "phase": "Development",
        "completed": false
      }
    ]
  }
}
```

### Brief Management (`/api/briefs`)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Public service health check (no secrets or internal metrics exposed) |
| `GET` | `/api/health/details` | Protected observability metrics (requires `METRICS_API_KEY`; 404 when unset) |
| `POST` | `/api/briefs` | Save a new analyzed/edited brief (`201`, or `200` on `Idempotency-Key` replay) |
| `GET` | `/api/briefs?page=1&limit=10&search=` | List briefs (newest-first, paginated, title search) |
| `GET` | `/api/briefs/:id` | Retrieve a single brief by MongoDB ObjectId |
| `PATCH` | `/api/briefs/:id` | Update title, summary, arrays, completion status, or `finalBrief` (`originalRequest` is immutable; supports `If-Unmodified-Since` optimistic concurrency returning `409 CONFLICT`) |
| `DELETE` | `/api/briefs/:id` | Delete a brief by ID |

### Error Response Format

```json
{
  "success": false,
  "code": "ANALYSIS_FAILED",
  "message": "Unable to analyse the project request. Please try again."
}
```

| HTTP | Code | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid request body/query |
| `400` | `BAD_JSON` | Malformed JSON body |
| `400` | `INVALID_ID` | Invalid MongoDB ObjectId |
| `400` | `PAYLOAD_TOO_LARGE` | Request body exceeded size limit |
| `403` | `CORS_FORBIDDEN` | Disallowed browser origin |
| `404` | `NOT_FOUND` | Route or brief not found |
| `409` | `CONFLICT` | Optimistic-concurrency conflict (`If-Unmodified-Since` mismatch) |
| `429` | `RATE_LIMITED` | Rate limit exceeded |
| `500` | `ANALYSIS_FAILED` | AI output failed strict validation after retries |
| `500` | `INTERNAL_ERROR` | Unexpected server error |
| `503` | `AI_UNAVAILABLE` | LLM provider unconfigured, unreachable, or timed out |
| `503` | `DATABASE_UNAVAILABLE` | MongoDB is not configured or unreachable |

## Testing

### Automated Tests (Mocked AI & In-Memory Brief Store)

```bash
npm test
```

Tests cover validation rules, anti-hallucination evidence checking, prompt-injection delimiter escaping, retry handling, error codes, CORS, CRUD endpoints, and real `503 DATABASE_UNAVAILABLE` behavior when MongoDB is disconnected. No paid API calls are required.

| Test file | Scope |
| --- | --- |
| `tests/analysis.api.test.js` | `POST /api/analyze` contract, health response, CORS allow/block |
| `tests/briefs.api.test.js` | Brief CRUD flow with an in-memory store; `503 DATABASE_UNAVAILABLE` when MongoDB is disconnected |
| `tests/validation.test.js` | JSON extraction, verbatim evidence, duplicate IDs, priorities, unknown references, 100-item backend limit enforcement |
| `tests/reliability.test.js` | Circuit breaker, transient retry with backoff, retry caps, concurrency limits, idempotency and conflict handling |
| `tests/security.test.js` | Log redaction, oversized payload/array rejection, Helmet headers, `render.yaml` sanity checks |
| `tests/ai-qa.suite.test.js` | 22 simulated project requests with mocked valid and adversarial LLM outputs |
| `tests/ai.gemini.test.js` | Gemini request building and `responseJsonSchema` sanitisation (no length bounds sent to Gemini; required fields/enums intact) |
| `tests/ai.reliability-budget.test.js` | Overall retry budget (`LLM_TOTAL_BUDGET_MS`) enforcement |
| `tests/frontend.briefApi.test.js` | Frontend API helper (`frontend/src/services/briefApi.js`) with Vite env stubbed |
| `tests/integration.contract.test.js` | Frontend/backend payload contract via `normalizeAnalysisResponse` |
| `tests/prompt.test.js` | Prompt service rules, evidence isolation, and injection-delimiter neutralising |

### Manual Testing with `curl`

```bash
# Health check
curl http://localhost:5000/api/health

# Analyze request
curl -X POST http://localhost:5000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"title":"Portfolio Website","requirements":"Create a modern portfolio website with three sections and finish ASAP."}'

# List saved briefs
curl "http://localhost:5000/api/briefs?page=1&limit=10"
```

## Frontend Integration

In `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000
VITE_ANALYZE_ENDPOINT=/api/analyze
VITE_REQUEST_TIMEOUT_MS=150000
```

`VITE_API_BASE_URL` must be the backend **origin only, without `/api`** — the frontend appends `/api/analyze` and `/api/briefs` itself. Do not use the old name `VITE_API_URL`, and do not append `/api` to the value.

Alternatively, leave `VITE_API_BASE_URL` empty when using the Vite dev proxy configured in `frontend/vite.config.js` (`/api` → `http://localhost:5000`).

## Deployment (Render / Equivalent Node.js Host)

A ready-to-use Render Blueprint is provided at [`../render.yaml`](../render.yaml).

### Step-by-Step Render Deployment

1. **Provision MongoDB Atlas**
   - Create a cluster (M0 free tier works for demos) and a database user with read/write access limited to the `briefready` database.
   - Under **Network Access**, allow your Render service's outbound IPs (or `0.0.0.0/0` only temporarily for hackathon demos if static outbound IPs are unavailable).
   - Copy the `mongodb+srv://...` connection string (URL-encode special characters in the password).

2. **Deploy Backend on Render**
   - Create a **New Web Service** connected to this repository (branch: `backend` or your merged `main`), or import `render.yaml`.
   - **Root Directory**: `backend`
   - **Build Command**: `npm ci`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
   - **Node Version**: `>=20.19.0`

3. **Configure Environment Variables in Render Dashboard**
   - `NODE_ENV=production`
   - `TRUST_PROXY=1` *(ensures `express-rate-limit` reads real client IPs behind Render's proxy)*
   - `MONGODB_URI=<your-mongodb-atlas-uri>`
   - `FRONTEND_URL=https://<your-deployed-frontend-domain>` *(comma-separated if multiple origins; HTTPS only; no wildcards in production)*
   - `LLM_PROVIDER=<openai|gemini|anthropic|openai-compatible>`
   - `LLM_API_KEY=<your-backend-only-api-key>`
   - `LLM_MODEL=<model-name>`
   - `LLM_BASE_URL=<https-url>` *(only if using `openai-compatible`; plaintext `http://` is blocked in production)*

4. **Connect the Deployed Frontend**
   - In your frontend host (Vercel / Netlify / Render Static Site), set:
     ```env
     VITE_API_BASE_URL=https://<your-backend-domain>
     VITE_ANALYZE_ENDPOINT=/api/analyze
     VITE_REQUEST_TIMEOUT_MS=150000
     ```
   - Rebuild and redeploy the frontend.

5. **Post-Deploy Verification Checklist**
   - `GET https://<your-backend-domain>/api/health` returns `200`, `database.connected: true`, and `ai.configured: true`.
   - `POST https://<your-backend-domain>/api/analyze` succeeds from the deployed frontend origin over HTTPS with valid CORS headers.
   - Save a brief in the UI, then toggle deliverables / edit the title and confirm the `PATCH` updates persist; reopen it from the Saved Briefs section (list/search/open) and verify deletion there.
   - Verify browser DevTools Network tab shows zero leaked API keys or MongoDB credentials.

> **Do not commit `.env`** and never put `LLM_API_KEY` or `MONGODB_URI` in frontend environment variables (`VITE_*`).

## Dependency Security Notes

Run `npm audit` regularly inside `backend/`. Before upgrading major versions (`mongoose@9`, `zod@4`), run `npm test` and test MongoDB/validation behavior thoroughly in staging.
