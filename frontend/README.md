# BriefReady Frontend

React + Vite + Tailwind CSS frontend for **BriefReady** (Team-Rocket, CodeWarriors India 2026 National Hackathon). BriefReady turns rough project notes, client emails, and stakeholder messages into a structured project brief with Confirmed, Unclear, and Missing requirements, original-request evidence, clarification questions, and a deliverables checklist.

The frontend is the user-facing workspace for that workflow. It captures the project title and requirements, sends them to the BriefReady backend for AI analysis, renders the returned structured brief, and lets users copy it or save it to MongoDB through the backend.

## Architecture Overview

### Responsibilities

- **Frontend (`frontend/`)**:
  - Project title and requirements input with live word/character counters and minimum-length feedback.
  - Request submission to the backend analysis API with loading, success, and error states.
  - Response normalization and client-side structural checks (including required evidence on Confirmed/Unclear items).
  - Requirements board with status distribution, category filters, evidence quotes, and requirement explanations.
  - Clarification Questions and Deliverables Checklist. Completion toggles for an unsaved analysis are held in frontend state only; for a saved brief, title edits and deliverable toggles persist through the backend (`PATCH /api/briefs/:id`).
  - Copy Brief (clipboard), Save Brief (persists through the backend), New Brief, and Clear/reset flows.
  - Responsive layout and accessible feedback/interaction states.
- **Backend (`../backend`)**:
  - Request validation, prompt construction, configurable LLM provider calls, strict Zod + verbatim-evidence validation, and controlled retries.
  - Rate limiting, security headers, CORS, centralized error handling.
  - MongoDB CRUD for briefs via `/api/briefs`.
  - The frontend never talks directly to the LLM provider or MongoDB.
- **Communication**:
  - JSON over HTTP using `fetch`.
  - Development: the Vite dev proxy forwards `/api/*` to `http://localhost:5000`.
  - Production: the frontend uses `VITE_API_BASE_URL` as the backend origin; the backend must allow the deployed frontend origin through `FRONTEND_URL`.

### API Service Layer and State Management

- **API service layer** — `src/services/briefApi.js`
  - Exports `analyzeProjectRequest`, `saveBrief`, and the `BriefApiError` class.
  - Handles JSON headers, timeouts via `AbortController`, external abort signals, non-JSON responses, HTTP errors, network errors, and response validation.
  - `buildSaveBriefPayload` maps the analyzed result to the backend's strict brief schema (omitting fields the backend does not accept for each item type).
- **Response contract/normalization** — `src/types/briefContract.js`
  - `normalizeAnalysisResponse` accepts a top-level or `data`-wrapped payload.
  - Requires `confirmed`, `unclear`, `missing`, `clarificationQuestions` (or `clarification_questions`), and `deliverables` arrays.
  - Rejects the response if any Confirmed or Unclear item lacks non-empty `evidence`.
- **Configuration** — `src/config/env.js`
  - Reads `VITE_API_BASE_URL`, `VITE_ANALYZE_ENDPOINT`, and `VITE_REQUEST_TIMEOUT_MS` at build time.
  - Exposes a frozen `APP_CONFIG` object with combined URLs, timeout, and minimum requirements length (`20`).
- **State management** — `src/hooks/useBriefAnalysis.js`
  - A single custom hook owns all workspace state with React built-ins (`useState`, `useRef`, `useCallback`, `useEffect`).
  - No Redux, Zustand, React Router, or other state/routing library is used.
  - State includes title, requirements, status, validation error, feedback banner, analysis result, last submitted timestamp, save state (`isSaving`, `saveFeedback`, `savedBriefId`), and a `formResetKey` used to remount the form/board after reset.
  - `RequirementsBoard` keeps small local UI state for the active filter and Copy status.

## Technology Stack

Only dependencies actually present in `package.json`:

| Layer | Technology | Version (package.json) |
| --- | --- | --- |
| UI library | React | `^18.3.1` |
| DOM renderer | React DOM | `^18.3.1` |
| Build tool / dev server | Vite | `^5.4.11` |
| React plugin for Vite | `@vitejs/plugin-react` | `^4.3.4` |
| Styling | Tailwind CSS | `^3.4.16` |
| CSS processing | PostCSS | `^8.4.49` |
| Vendor prefixes | Autoprefixer | `^10.4.20` |
| Language | JavaScript (ES Modules, `.js`/`.jsx`) | — |

- The project uses plain JavaScript with JSDoc typedefs for the brief contract; TypeScript is not configured.
- There is no frontend test runner or lint script configured in `frontend/package.json`.
- Fonts (`Inter`, `Plus Jakarta Sans`) are loaded from Google Fonts in `index.html`; custom navy/teal colors and card shadows are defined in `tailwind.config.js`.

## Folder Structure

```text
frontend/
  public/
    briefready-logo.jpeg   # Brand logo served at /briefready-logo.jpeg
  src/
    components/
      landing/
        HeroSection.jsx          # Hero, CTA anchors, output-structure preview
        WorkflowOverview.jsx     # Three-step "how it works" section
      layout/
        Navbar.jsx               # Sticky header, section links, mobile menu
        Footer.jsx               # Footer links and attribution
      results/
        ResultsSection.jsx       # Clarification Questions + Deliverables section
        ClarificationQuestions.jsx
        DeliverablesChecklist.jsx
      ui/
        Badge.jsx                # Variant-based pill badge
        BrandLogo.jsx            # Logo image + optional wordmark
        Button.jsx               # Variant/size button with loading state
        Icons.jsx                # Inline SVG icon set
        SectionHeader.jsx        # Eyebrow/title/description/action header
      workspace/
        RequirementInputForm.jsx # Title + requirements inputs, counters, actions
        RequirementsBoard.jsx    # Overview, Save/Copy/New buttons, filters, columns
        RequirementColumn.jsx    # Reusable Confirmed/Unclear/Missing card column
        SavedBriefsSection.jsx   # Saved Briefs list, title search, open/delete
        StatusBanner.jsx         # Accessible status/alert banner
    config/
      env.js                     # Reads VITE_* variables into APP_CONFIG
    hooks/
      useBriefAnalysis.js        # Workspace state, API calls, save/reset logic
    services/
      briefApi.js                # fetch wrappers, payload mapping, errors
    types/
      briefContract.js           # JSDoc types and response normalizer
    App.jsx                      # Page composition and New Brief scroll/focus
    index.css                    # Tailwind layers, base fonts, reduced-motion CSS
    main.jsx                     # React root render
  .env.example                   # Documented frontend environment variables
  .gitignore                     # Ignores node_modules, dist, .env, .env.local, .env.*.local
  index.html                     # HTML entry, meta tags, Google Fonts, #root
  package.json                   # Scripts and dependencies
  postcss.config.js              # Tailwind + Autoprefixer plugins
  tailwind.config.js             # Content paths, navy/teal palettes, fonts, shadows
  vite.config.js                 # React plugin, port 5173, /api dev proxy
  README.md                      # This file
```

`dist/` is generated by `npm run build` and is intentionally ignored by Git. `node_modules/` is also ignored.

## Setup & Installation

### Prerequisites

- Node.js **20.19.0 or newer** and npm. (Vite 6 itself supports Node.js 18, 20, and 22+; BriefReady requires 20.19.0+ because of the backend's `engines` requirement in `backend/package.json`.)
- The BriefReady backend running and reachable:
  - Default local backend URL: `http://localhost:5000`
  - The backend needs a configured LLM provider for `/api/analyze` and MongoDB for `/api/briefs`.
  - See [`../backend/README.md`](../backend/README.md) for backend setup.

### Install and Start

```bash
cd frontend
npm install
```

Optional: create a local env file (no frontend env file is required for default local development, since the Vite proxy handles `/api`):

```bash
cp .env.example .env
# Windows PowerShell: Copy-Item .env.example .env
```

Start the Vite dev server:

```bash
npm run dev
```

Local development URL: **http://localhost:5173**

`vite.config.js` sets `server.port: 5173`, `server.open: true`, and proxies `/api` to `http://localhost:5000`.

Start the backend in a separate terminal:

```bash
cd backend
npm install
# Configure backend/.env first (LLM + MongoDB settings)
npm run dev
```

> The frontend does not require `backend/.env`, API keys, or MongoDB credentials. Only the backend needs those secrets.

## Environment Variables

The frontend reads the following `VITE_` variables in `src/config/env.js`:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | No (production on a different origin: Yes) | `""` | Backend **origin** only, e.g. `http://localhost:5000` or `https://your-backend.onrender.com`. Trailing slashes are stripped. Leave empty to use relative `/api/*` requests through the Vite dev proxy (development) or same origin (production). Do **not** append `/api` — the app appends `/api/analyze` and `/api/briefs` itself. |
| `VITE_ANALYZE_ENDPOINT` | No | `/api/analyze` | Analysis endpoint path appended to `VITE_API_BASE_URL`. A leading `/` is added if missing. |
| `VITE_REQUEST_TIMEOUT_MS` | No | `150000` | Browser request timeout in milliseconds for analysis and save requests. Must stay above the backend AI request budget so the browser does not abort before the backend responds. |

### How URLs Are Built

- `analyzeUrl = VITE_API_BASE_URL + VITE_ANALYZE_ENDPOINT`
  - Default with empty base: `/api/analyze`
  - Example: `http://localhost:5000` + `/api/analyze` → `http://localhost:5000/api/analyze`
- `saveUrl = VITE_API_BASE_URL + /api/briefs`
  - Default with empty base: `/api/briefs`
  - Example: `http://localhost:5000` + `/api/briefs` → `http://localhost:5000/api/briefs`

> **Important:** The frontend reads **`VITE_API_BASE_URL`** (not the older name `VITE_API_URL`) and expects the backend origin without `/api`. This matches the variable documented in `backend/README.md`'s Frontend Integration section.

### Frontend vs. Backend Variables

Frontend `VITE_*` values are compiled into the browser bundle and are **public**. Never place secrets in them.

| Scope | Variables | Where they belong |
| --- | --- | --- |
| Frontend (public) | `VITE_API_BASE_URL`, `VITE_ANALYZE_ENDPOINT`, `VITE_REQUEST_TIMEOUT_MS` | `frontend/.env` or hosting provider build env |
| Backend (secret/server-only) | `LLM_API_KEY`, `LLM_PROVIDER`, `LLM_MODEL`, `LLM_BASE_URL`, `MONGODB_URI`, `PORT`, `NODE_ENV`, `FRONTEND_URL`, rate-limit/retry settings | `backend/.env` or backend hosting provider env |

`frontend/.gitignore` ignores `.env`, `.env.local`, and `.env.*.local`. Only `.env.example` should be committed. Never commit real credentials or API keys.

## Application Features

### Implemented

| Feature | Implementation | Notes |
| --- | --- | --- |
| Project title & requirements input | `RequirementInputForm.jsx` | Controlled `<input id="project-title">` (max 120 chars) and controlled `<textarea id="project-requirements">`. Optional title. |
| Live counters & validation | `RequirementInputForm.jsx`, `useBriefAnalysis.js` | Live word count, character count, title length counter, remaining characters, and a "Ready to analyze" state. Blocks empty input and input shorter than **20 trimmed characters** with inline validation and a warning banner. Ctrl/Cmd+Enter submits. |
| AI-powered analysis via backend | `analyzeProjectRequest` in `briefApi.js` | `POST /api/analyze` with `{ title, requirements }`. Uses real backend responses only — no mock or fallback analysis data. |
| Response normalization & structural checks | `normalizeAnalysisResponse` in `briefContract.js` | Verifies required arrays exist and Confirmed/Unclear items include non-empty evidence. Invalid responses produce an `INVALID_RESPONSE` error. |
| Confirmed / Unclear / Missing board | `RequirementsBoard.jsx`, `RequirementColumn.jsx` | Three columns with status colors, counts, per-item title/details/category, loading skeletons, and empty states. |
| Evidence display & explanations | `RequirementColumn.jsx` | Confirmed and Unclear items show an **Original Request Evidence** quote block. Unclear and Missing items show a **Why it's unclear** / **Why it's missing** reason block. |
| Results overview & distribution | `RequirementsBoard.jsx` | Shows project title (or "Project Brief"), summary, total classified items, a proportional distribution meter, and a count legend. |
| Requirement filtering | `RequirementsBoard.jsx` | Tab list: All, Confirmed, Unclear, Missing. Active filter resets to All when the analysis result changes or the board remounts. |
| Clarification questions | `ClarificationQuestions.jsx` | Ordered list with question, optional context, priority badge (`High`/`Medium`/`Low`), and optional `Ref: <relatedRequirementId>` badge. Loading skeleton and empty state. |
| Deliverables checklist | `DeliverablesChecklist.jsx`, `useBriefAnalysis.js` | Checklist with completion toggle (`toggleDeliverable`), progress bar, completed/total count badge, description, and phase badge. New analyses return `completed: false`. On an already-saved brief, toggles **are persisted** via a serialized `PATCH /api/briefs/:id` queue (one request in flight, rapid toggles coalesced, `If-Unmodified-Since` optimistic concurrency); toggles made before saving are stored as part of the save. |
| Copy Brief | `RequirementsBoard.jsx` | Formats the current title, summary, all requirement sections, clarification questions, and deliverables as plain text and writes it to the clipboard via `navigator.clipboard.writeText`. Shows success or a manual-copy fallback error; the message clears after ~2.8 seconds. |
| Save Brief | `RequirementsBoard.jsx`, `useBriefAnalysis.js`, `briefApi.js` | Sends `POST /api/briefs` (with an `Idempotency-Key` header reused on retries) with the mapped brief payload. Shows `Saving...`, then `Saved`, with inline success/error status feedback. Requires a completed analysis. Persistence is handled by the backend/MongoDB. After a successful save, the Saved Briefs list refreshes so the new brief appears there. |
| Project-title editing (saved brief) | `RequirementsBoard.jsx`, `useBriefAnalysis.js` | After saving, **Update** switches the existing title input into edit mode; **Save Update** persists via `PATCH /api/briefs/:id`, **Cancel** restores the last saved title without sending a request. |
| Saved Briefs section | `SavedBriefsSection.jsx`, `useBriefAnalysis.js`, `briefApi.js`, `App.jsx` | Automatically loaded from `GET /api/briefs` on page mount. Cards show title, summary, status counts, deliverable progress, and last-updated date, with a total-count badge. **Search** filters by title (submit-triggered; backend does an escaped case-insensitive match). **Open Brief** (`GET /api/briefs/:id`) restores the brief into the workspace — title, requirements, results, and saved-brief id/`updatedAt` — so title edits and checklist toggles keep syncing via `PATCH`; the open brief is badged and its button reads **Reload**. **Delete** uses an inline two-step confirmation (`DELETE /api/briefs/:id`); deleting the open brief clears the workspace save state. The section requests **12 briefs per load and has no pagination controls**, so briefs beyond the first 12 are not reachable from the UI. Loading (skeleton cards), empty ("No saved briefs yet"), search-empty ("No saved briefs match your search"), and error states are all rendered. |
| Duplicate-save protection | `useBriefAnalysis.js` | A synchronous `isSavingRef` guard blocks double clicks; a stored analysis signature blocks saving the same analysis twice (deliverable completion flags are excluded so toggling them after saving still counts as the same analysis). Save context tokens ignore stale responses. State resets on a new analysis or New Brief. |
| New Brief | `App.jsx`, `useBriefAnalysis.js` | Calls `resetForm()`, clears title, requirements, result, validation/feedback banners, status, and save state; increments `formResetKey` to remount the input form and board (clearing inputs, filters, and board-local UI state); scrolls to `#analyze`; focuses the empty Project Title field. |
| Clear | `RequirementInputForm.jsx` (`onReset`) | Calls the same `resetForm()` state reset (no scroll/focus). Disabled while loading or when there is nothing to reset. |
| Loading, success & error feedback | `StatusBanner.jsx`, `useBriefAnalysis.js` | Loading banner plus skeleton cards; success banner after analysis; warning/error banners for validation, HTTP errors, timeouts, network failures, or invalid responses. Connectivity failures are labeled "Backend service unavailable" and entered text is preserved. |
| Responsive design | Tailwind classes across components | Mobile-first layouts, stacked actions on small screens, responsive grids, and a collapsible mobile navigation menu. |
| Accessibility | Components | Semantic sections, labeled inputs (`htmlFor`), `aria-describedby`, `aria-invalid`, `aria-busy`, `aria-live`/`role="status"`/`role="alert"`, `aria-pressed` on deliverable toggles, tab semantics (`role="tablist"`, `role="tab"`, `aria-selected`), visible focus rings, `aria-expanded`/`aria-controls` for mobile nav, and `prefers-reduced-motion` handling in `index.css`. |

### Planned / Not Implemented in the Frontend

These are **not** present in the current frontend code and should not be assumed to exist:

- **Inline editing of generated requirement items, questions, and summary** — confirmed/unclear/missing items, clarification questions, and the summary are read-only in the results board; the editable elements are the pre-analysis input fields, the saved brief's project title, and the deliverable completion toggles.
- **Pagination controls for Saved Briefs** — the section loads the first 12 briefs (`GET /api/briefs?page=1&limit=12`) and offers no pager, so older briefs beyond that page cannot be reached from the UI (they remain available via the API).
- **Persisting unsaved workspace state across refresh** — the current (unsaved) analysis lives only in React state (nothing in `localStorage`/`sessionStorage`); after a refresh, reopen a persisted brief from the Saved Briefs section.
- **User authentication / accounts / ownership UI** — not present; briefs live in a single shared collection, so anyone who can reach the API can list, modify, or delete them.
- **Automated frontend component/browser tests** — not configured (no frontend test runner). The frontend API helper is covered by `backend/tests/frontend.briefApi.test.js` and the payload contract by `backend/tests/integration.contract.test.js` in the backend suite; remaining verification relies on the production build and manual checks.

## Frontend-Backend Integration

### API Service Layer (`src/services/briefApi.js`)

- Uses native `fetch` with `Content-Type: application/json` and `Accept: application/json`.
- Each request creates an `AbortController` and a timeout timer based on `APP_CONFIG.requestTimeoutMs`; an optional external `signal` is forwarded for cancellation.
- Errors are normalized to `BriefApiError` with codes:
  - `NETWORK_ERROR` — fetch failed / backend unreachable.
  - `TIMEOUT` — client timeout fired.
  - `HTTP_ERROR` — non-OK HTTP status (uses backend `message` when available).
  - `INVALID_RESPONSE` — non-JSON payload or response failed schema normalization.
  - `ABORTED` — request cancelled by the user/reset/unmount.
- Save Brief uses the same timeout, abort handling, and error conventions as analysis.

### Endpoints Used by the Frontend

| Method | URL | Used by | Purpose |
| --- | --- | --- | --- |
| `POST` | `${VITE_API_BASE_URL}/api/analyze` | `analyzeProjectRequest` | Analyze raw project requirements |
| `POST` | `${VITE_API_BASE_URL}/api/briefs` | `saveBrief` | Persist an analyzed brief through the backend/MongoDB |

| `GET` | `${VITE_API_BASE_URL}/api/briefs?page=1&limit=12&search=<query>` | `listBriefs` (via `loadSavedBriefs`) | Load the Saved Briefs list (auto-loaded on mount; `search` only when a title query is submitted) |
| `GET` | `${VITE_API_BASE_URL}/api/briefs/:id` | `getBrief` (via `openSavedBrief`) | Open a saved brief and restore it into the workspace |
| `PATCH` | `${VITE_API_BASE_URL}/api/briefs/:id` | `updateBrief` (serialized update queue) | Persist project-title edits and deliverable toggles; sends `If-Unmodified-Since` for optimistic concurrency |
| `DELETE` | `${VITE_API_BASE_URL}/api/briefs/:id` | `deleteBrief` (via `removeSavedBrief`) | Delete a saved brief after inline confirmation |

Backend routes not called by the frontend: `GET /api/health` (health checks only).

### Analysis Request

```json
{
  "title": "Portfolio Website",
  "requirements": "Create a modern portfolio website with three sections and finish ASAP."
}
```

- `title` is trimmed; an empty title is sent as `null`.
- `requirements` is trimmed.

### Analysis Response (`200 OK`)

The frontend accepts either `{ success, data }` or a top-level brief object, as long as the required arrays are present. The backend returns:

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

The normalizer maps this into the frontend `BriefAnalysisResult` shape (`originalRequest`, `summary`, the five arrays). It also accepts string items for `missing`, `clarificationQuestions`, and `deliverables`, derives fallback IDs, and accepts `clarification_questions` as an alias. Confirmed and Unclear items without valid `evidence` invalidate the response.

### Save Brief Request (`POST /api/briefs`)

`buildSaveBriefPayload` maps the current title, original request, and analysis result to the backend's strict brief schema:

```json
{
  "title": "Portfolio Website",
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
```

Mapping rules:
- `title` is trimmed or `null`; `originalRequest` is trimmed.
- Confirmed items send `id`, `title`, `details`, `category`, `evidence`.
- Unclear items send the same plus `reason`.
- Missing items send `id`, `title`, `details`, `category`, `reason` (no evidence).
- Clarification questions send `id`, `question`, `context`, `priority`, `relatedRequirementId`.
- Deliverables send `id`, `title`, `description`, `phase`, `completed`.
- `finalBrief` is not sent by the frontend.

The backend responds with the saved brief (`201 Created`, or `200` on an idempotency replay when an `Idempotency-Key` is supplied). The frontend requires `payload.success` to be truthy and `payload.data` to be a non-null object, and stores `data.id` as `savedBriefId`.

### Error Handling and Backend-Unavailable Feedback

- **Network failure / timeout:** `BriefApiError` with `NETWORK_ERROR` or `TIMEOUT`; the UI shows a "Backend service unavailable" info banner with the error message and preserves entered text so the user can retry.
- **404 with empty `VITE_API_BASE_URL`:** a targeted message explains that the endpoint is not connected and suggests configuring `VITE_API_BASE_URL` or enabling the Vite proxy.
- **Other HTTP errors:** the backend's `message` (or a generic HTTP status message) is shown in an error banner.
- **Invalid response:** non-JSON or schema-incompatible payloads show an "Unable to complete analysis" error banner.
- **Save errors:** surfaced in the board's save status line (`role="status"`), with the button re-enabled so the user can retry.
- **Cancellation/reset:** in-flight analysis is aborted; stale save results are ignored using a save context counter.

Backend error envelopes look like:

```json
{
  "success": false,
  "code": "AI_UNAVAILABLE",
  "message": "The AI analysis provider is temporarily overloaded or unavailable. Please try again shortly."
}
```

The frontend displays `message` (falling back to `detail` or `error`) for non-OK responses.

### Vite Development Proxy

Configured in `vite.config.js`:

```js
server: {
  port: 5173,
  open: true,
  proxy: {
    '/api': {
      target: 'http://localhost:5000',
      changeOrigin: true,
    },
  },
}
```

With `VITE_API_BASE_URL` empty, the browser calls `/api/analyze` and `/api/briefs` on `http://localhost:5173`, and Vite forwards them to the backend on port 5000. This avoids CORS during local development. The proxy only applies to `npm run dev`; production builds need `VITE_API_BASE_URL` or an equivalent reverse proxy.

## Running the Application

### Scripts (from `frontend/package.json`)

| Command | Script | Purpose |
| --- | --- | --- |
| `npm run dev` | `vite` | Start development server at `http://localhost:5173` with the `/api` proxy |
| `npm run build` | `vite build` | Create a production build in `frontend/dist/` |
| `npm run preview` | `vite preview` | Serve the built `dist/` locally (Vite default preview port `4173`) |

There is no `test` or `lint` script in the frontend package.

### Running Backend + Frontend Together

1. Terminal 1 — backend:
   ```bash
   cd backend
   npm install
   # Configure backend/.env with LLM and MongoDB settings
   npm run dev
   ```
   Backend listens on `http://localhost:5000` by default.
2. Terminal 2 — frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.
3. Confirm backend health from a browser/curl: `GET http://localhost:5000/api/health` should return `200` with database/AI configuration status.

### Production Build and Preview

```bash
cd frontend
npm run build
npm run preview
```

- `npm run build` emits static assets to `frontend/dist/` (`index.html`, `assets/*.js`, `assets/*.css`, and the logo copied from `public/`).
- `npm run preview` is a static preview of `dist/`. Because `vite.config.js` only defines `server.proxy` (not `preview.proxy`), relative `/api` calls in preview will not reach the backend. To test API calls against a preview build, set `VITE_API_BASE_URL` before building (e.g. `http://localhost:5000`) or use `npm run dev`.

## Testing & Verification

### Automated Tests

- **None exist in the frontend.** `frontend/package.json` has no `test` script and no test framework dependencies.
- The backend has its own automated test suite (`cd backend && npm test`); see the backend README.

### Build Verification

```bash
cd frontend
npm run build
```

A successful build transforms the React modules and outputs `dist/index.html` plus hashed CSS/JS assets without errors. This verifies imports, JSX compilation, Tailwind/PostCSS processing, and production bundling — it does not test runtime behavior.

### Manual Verification Steps

Prerequisites: backend running with a configured LLM provider and MongoDB connection.

1. Start backend and frontend; open `http://localhost:5173`.
2. **Input validation**
   - Click Analyze with empty requirements → warning banner and inline error appear.
   - Enter fewer than 20 trimmed characters → remaining-character message appears; submit → warning banner/error.
   - Enter valid requirements → "Ready to analyze" appears; word/character counters update.
3. **Analysis flow**
   - Optionally enter a Project Title, then click **Analyze Requirements** (or press Ctrl/Cmd+Enter).
   - Verify loading banner and skeleton cards appear and inputs/actions are disabled while loading.
   - Verify a success banner appears and the requirements board, clarification questions, and deliverables populate from the backend.
4. **Requirements board**
   - Verify Confirmed/Unclear/Missing counts and distribution meter/legend.
   - Verify Confirmed and Unclear cards show an "Original Request Evidence" quote that matches the submitted text.
   - Verify Unclear and Missing cards show their explanations.
   - Click each filter tab (All, Confirmed, Unclear, Missing) and verify only that column/columns view changes.
5. **Clarification questions & deliverables**
   - Verify questions show context, priority, and `Ref:` when provided.
   - Toggle a deliverable checkbox; verify progress/count/line-through update.
6. **Copy Brief**
   - Click **Copy Brief**; verify "Brief copied to clipboard." appears and paste-save to confirm the text contains all sections. (If clipboard permissions are blocked, verify the manual-copy error appears.)
7. **Save Brief**
   - Click **Save Brief**; verify `Saving...` then `Saved`, success message, and button disabled after success.
   - Verify persistence through the backend, e.g. `GET http://localhost:5000/api/briefs?page=1&limit=10` or MongoDB Atlas.
   - Verify clicking Save again on the same analysis is blocked ("This analysis has already been saved.").
   - Toggle a deliverable after saving; verify the Saved state/signature still prevents a duplicate save.
8. **New Brief / Clear**
   - Click **New Brief**; verify the title and requirements are empty, analysis/results disappear, banners clear, filters reset to All, Save state resets, the page scrolls to the input section, and focus lands on Project Title.
   - Enter text and click **Clear**; verify inputs and feedback/reset state clear.
9. **Error handling**
   - Stop the backend and submit an analysis; verify "Backend service unavailable" feedback and that entered text is preserved. Restart the backend to recover.
10. **Responsive/accessibility spot-check**
    - Resize to mobile width; verify mobile nav opens/closes and action buttons stack.
    - Tab through inputs/buttons and confirm visible focus rings and screen-reader labels/status roles.

## Deployment

The frontend is a static Vite build and can be hosted on any static/edge host (Vercel, Netlify, Render Static Site, Cloudflare Pages, GitHub Pages, or any static web server).

### Build Configuration

| Setting | Value |
| --- | --- |
| Root directory | `frontend` |
| Install command | `npm ci` (or `npm install`) |
| Build command | `npm run build` |
| Output/Publish directory | `dist` |
| Node version | 18+ (20 LTS recommended) |

No `vercel.json`, `netlify.toml`, or frontend `render.yaml` is present in the repo; use the host's standard Vite/static settings. The app uses hash-anchor navigation only, so no SPA rewrite rules are required beyond serving `dist/index.html`.

### Required Production Environment Variables

Set these in the frontend host's build environment **before building** (Vite bakes `VITE_*` values into the bundle):

```env
VITE_API_BASE_URL=https://<your-backend-domain>
VITE_ANALYZE_ENDPOINT=/api/analyze
VITE_REQUEST_TIMEOUT_MS=150000
```

- `VITE_API_BASE_URL` must be the deployed backend **origin** without a trailing `/api` (e.g. `https://briefready-backend.onrender.com`). The app appends `/api/analyze` and `/api/briefs`.
- Set `VITE_ANALYZE_ENDPOINT` / `VITE_REQUEST_TIMEOUT_MS` only if overriding defaults.
- If you change an env var, rebuild and redeploy the frontend.

### Connecting the Deployed Frontend to the Deployed Backend

1. Deploy the backend (see [`../backend/README.md`](../backend/README.md) and repo `render.yaml`) and note its HTTPS origin.
2. In the backend hosting environment, set `FRONTEND_URL` to the deployed frontend origin (e.g. `https://your-frontend.vercel.app`; comma-separated for multiple origins). Production CORS does not allow wildcards.
3. In the frontend host, set `VITE_API_BASE_URL` to the backend origin, build, and deploy.
4. Post-deploy verification:
   - `GET https://<backend-domain>/api/health` returns `200`.
   - Analysis from the deployed frontend succeeds and browser DevTools shows requests to `https://<backend-domain>/api/analyze` with valid CORS headers.
   - Save Brief returns success and the brief is visible through the backend/MongoDB.
   - Browser bundle/network traffic contains no LLM API keys or MongoDB credentials.

> **Do not commit `.env`** and never expose `LLM_API_KEY`, `MONGODB_URI`, or other backend secrets through `VITE_*` variables.

## Security Considerations

- **Secrets stay on the backend.** LLM provider keys (`LLM_API_KEY`) and MongoDB connection strings (`MONGODB_URI`) are used only by the backend. The frontend calls the backend's `/api/analyze` and `/api/briefs` endpoints; it never calls the LLM provider or MongoDB directly. Keeping secrets server-side prevents them from being downloaded by any visitor and allows rotation without redeploying the frontend.
- **`VITE_*` variables are public.** Vite replaces `import.meta.env.VITE_*` at build time, so values are visible in the shipped JavaScript bundle. Only non-secret configuration such as the backend base URL belongs there. Never prefix secrets with `VITE_`.
- **Git hygiene.** `.env`, `.env.local`, and `.env.*.local` are gitignored in `frontend/`. Commit only `.env.example` without real values.
- **Frontend validation is UX, not security.** The 20-character minimum and empty-input checks in the browser are conveniences and can be bypassed by calling the API directly. The backend performs authoritative Zod schema validation, size limits, strict brief payload validation, verbatim-evidence anti-hallucination checks, rate limiting, Helmet headers, and CORS allow-listing.
- **Response safety.** React escapes rendered text by default; the UI does not use `dangerouslySetInnerHTML`. Copy Brief uses the clipboard API only after a user click.
- **No authentication yet.** `/api/briefs` operates on a shared collection. Do not store private or sensitive project data in this demo deployment until authentication and per-user ownership are added on the backend.
