# BriefReady

**Clear Requirements. Confident Beginnings.**

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20%2B%20Mongoose-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Gemini](https://img.shields.io/badge/AI-Gemini%20API-8E75B2?logo=googlegemini&logoColor=white)](https://ai.google.dev/)

BriefReady is a full-stack AI-powered project requirement analysis application built by **Team Rocket** for **CodeWarriors India 2026**. It turns unstructured client requests — rough notes, emails, chat messages, or a few rushed sentences — into a structured project brief that separates what was actually stated from what is ambiguous and what is missing.

Most client project requests arrive vague and incomplete. BriefReady analyses the natural-language request, classifies every requirement as **Confirmed**, **Unclear**, or **Missing**, ties each confirmed or unclear item back to an exact quote from the original request, drafts prioritised clarification questions, and produces a deliverables checklist.

The guiding principle is simple: **"Never turn an assumption into a requirement."**

This README documents the application as it exists in the repository. Features that are not implemented are listed separately in [Current Limitations and Future Improvements](#18-current-limitations-and-future-improvements).

---

## Table of Contents

1. [Project Title and Introduction](#1-project-title-and-introduction)
2. [Problem Statement](#2-problem-statement)
3. [Our Solution](#3-our-solution)
4. [Key Features](#4-key-features)
5. [Application Workflow](#5-application-workflow)
6. [System Architecture](#6-system-architecture)
7. [Technology Stack](#7-technology-stack)
8. [Project Structure](#8-project-structure)
9. [Getting Started](#9-getting-started)
10. [Environment Variables](#10-environment-variables)
11. [API Documentation](#11-api-documentation)
12. [AI Integration and Validation](#12-ai-integration-and-validation)
13. [Database Design](#13-database-design)
14. [Error Handling and Reliability](#14-error-handling-and-reliability)
15. [Testing and Verification](#15-testing-and-verification)
16. [Deployment](#16-deployment)
17. [Security Considerations](#17-security-considerations)
18. [Current Limitations and Future Improvements](#18-current-limitations-and-future-improvements)
19. [Team Rocket](#19-team-rocket)
20. [Conclusion](#20-conclusion)

---

## 1. Project Title and Introduction

**Project name:** BriefReady
**Tagline:** Clear Requirements. Confident Beginnings.
**Team:** Team Rocket
**Event:** CodeWarriors India 2026

Vague and incomplete client requests are one of the most common sources of rework in software projects. A client writes "I need a modern website with a login and payments, done quickly" and everyone involved quietly fills in the gaps with their own assumptions. Those assumptions later surface as disagreements about scope, budget, and deadlines.

BriefReady addresses this at the start of the project lifecycle. A user pastes the raw project request (and optionally a project title) into the workspace. The frontend sends it to the backend, which calls a configured AI provider, strictly validates the returned structure, and sends back a structured brief. The user can review the brief, copy it to the clipboard, or explicitly save it to MongoDB.

BriefReady does not invent requirements to fill gaps. Where information is absent, it says so and asks a clarifying question instead.

---

## 2. Problem Statement

| Problem | What happens in practice |
| --- | --- |
| **Unclear client requirements** | Requests describe goals in vague terms ("modern design", "fast", "finish ASAP") without measurable definitions. |
| **Missing project information** | Important decisions such as target users, timeline, content, integrations, or success criteria are never stated. |
| **Miscommunication between clients and developers** | Both sides read the same sentence and understand different scopes. |
| **Incorrect assumptions during project planning** | Developers and planners fill gaps with assumptions that later become disputed "requirements". |
| **Difficulty identifying deliverables and clarification needs** | Teams struggle to turn a paragraph of prose into a concrete checklist and a short list of questions worth asking the client. |

The cost is rework, scope creep, and eroded trust — usually discovered late in the project.

---

## 3. Our Solution

BriefReady converts an unstructured request into a structured brief in a single workflow:

- **Accepts natural-language project requests** — an optional title and a block of free-text requirements.
- **Uses AI to analyse requirements** — the backend calls a configurable LLM provider (Gemini is the default configured provider; see [AI Integration and Validation](#12-ai-integration-and-validation)).
- **Classifies requirements into Confirmed, Unclear, and Missing** — confirmed items are explicitly stated, unclear items are present but vague, ambiguous, contradictory, or incomplete, and missing items are important decisions the request never addresses.
- **Preserves evidence from the original request** — every Confirmed and Unclear item carries an exact verbatim quote from the original text. The backend rejects evidence that is not found verbatim in the request.
- **Generates clarification questions** — each with a context, a priority (`High`, `Medium`, or `Low`), and an optional link to the related requirement.
- **Creates a deliverables checklist** — actionable deliverables derived only from the explicitly requested scope, each with a description and a phase.

> ### "Never turn an assumption into a requirement."
>
> This is enforced in the AI system prompt and again in backend validation: confirmed items must have verbatim evidence in the original request, and confirmed items that describe missing or assumed information are rejected.

---

## 4. Key Features

### Implemented

| Feature | What it does |
| --- | --- |
| **Project title and requirement input** | Controlled title field (optional, max 120 characters) and requirements textarea with live word/character counters and minimum-length feedback (20 trimmed characters). Submits with the button or `Ctrl/Cmd + Enter`. |
| **AI-powered requirement analysis** | Submits `{ title, requirements }` to `POST /api/analyze`. The UI renders only real backend responses — there are no mock or fallback analysis results. |
| **Confirmed / Unclear / Missing classification** | Three-column requirements board with counts, status colours, and empty/loading states. |
| **Evidence-linked requirement results** | Confirmed and Unclear cards show an "Original Request Evidence" quote block containing the verified quote from the original request. |
| **Requirement explanations** | Unclear and Missing items show a "Why it's unclear" / "Why it's missing" reason block; items also display their details and category label. |
| **Results overview and status distribution** | Overview card with the brief title, summary, total classified items, a proportional status-distribution bar, and a count legend. |
| **Category filters** | Tab list (`All`, `Confirmed`, `Unclear`, `Missing`) that filters the visible columns and resets when a new analysis arrives. |
| **Prioritised clarification questions** | Ordered list showing the question, optional context, a priority badge, and an optional `Ref:` badge pointing back to the related requirement. |
| **Deliverables checklist** | Checklist with completion toggles, a progress bar, and a completed/total count. Deliverables start as `completed: false`. |
| **Copy Brief** | Formats the title, summary, all requirement sections, clarification questions, and deliverables as plain text and writes it to the clipboard. Shows a success message or a manual-copy fallback error. |
| **Save Brief (MongoDB)** | Persists the analysed brief through `POST /api/briefs` to MongoDB. Includes synchronous duplicate-click protection and blocks saving the same analysis twice. |
| **New Brief and Clear** | Clears the form, results, banners, filters, and save state. **New Brief** also scrolls to the input section and focuses the Project Title field. |
| **Loading states and error handling** | Loading banner and skeleton cards during analysis; success, warning, and error banners; validation errors; persistent input text after a connectivity failure. |
| **Responsive and accessible UI** | Mobile-first Tailwind layouts, collapsible mobile navigation, labelled inputs, `aria-live` status regions, tab semantics, visible focus rings, and reduced-motion handling. |

### Frontend behaviour worth knowing

- Saving requires a completed analysis and writes through the backend (`POST /api/briefs` with an `Idempotency-Key` header); the frontend never talks to the database directly.
- Deliverable completion toggles on an already-saved brief **are persisted**: toggling sends a serialized `PATCH /api/briefs/:id` update (with `If-Unmodified-Since` optimistic-concurrency protection), coalescing rapid toggles so the saved record matches the latest UI state. Toggles made before saving are stored as part of the save.
- **Project-title editing**: after saving, the title can be edited and persisted with **Save Update** (`PATCH`); cancelling restores the last saved title.
- **Saved Briefs section**: previously saved briefs can be listed, searched by title, reopened, and deleted with inline confirmation (calls `GET`/`DELETE /api/briefs`), so a saved brief survives a page refresh via this section.
- **Authentication is not implemented**: there are no accounts or login, and briefs live in a single shared collection (see [Current Limitations](#18-current-limitations-and-future-improvements)). Do not enter private or sensitive project data in this demo.

### Not implemented

See [Current Limitations and Future Improvements](#18-current-limitations-and-future-improvements) for the full list, including inline editing of generated requirement items/questions/summary and user authentication.

---

## 5. Application Workflow

1. The user enters a project title (optional) and a project description, then submits the request.
2. The frontend validates that the requirements are non-empty and at least 20 trimmed characters.
3. The frontend sends `POST /api/analyze` with `{ title, requirements }`.
4. The backend validates the request body against a strict Zod schema.
5. The configured AI provider analyses the request and returns structured JSON.
6. The backend validates and normalises the AI response: Zod schema checks, duplicate checks, verbatim-evidence checks, and reference checks. Invalid output is retried with the validation errors fed back to the model.
7. The structured results are returned to the frontend.
8. The user reviews the requirement categories, clarification questions, and deliverables; toggling deliverables updates the local checklist state.
9. The user can **Copy Brief** to the clipboard or **Save Brief** explicitly to MongoDB via `POST /api/briefs`.

```mermaid
flowchart TD
    A["User enters project title and requirements"] --> B["Frontend validates input"]
    B --> C["POST /api/analyze with title and requirements"]
    C --> D["Backend validates request with Zod"]
    D --> E["Build prompt and call configured AI provider"]
    E --> F{"AI output passes strict validation?"}
    F -- "No, retries remain" --> G["Send validation errors back to the model"]
    G --> E
    F -- "Yes" --> H["Backend returns structured brief data"]
    F -- "No, retries exhausted" --> I["Return 500 ANALYSIS_FAILED to the frontend"]
    I --> J["Frontend shows an error and preserves typed text"]
    H --> K["Frontend normalises and displays results"]
    K --> L["User reviews requirements, questions and deliverables"]
    L --> M["Copy Brief to clipboard"]
    L --> N["Save Brief: POST /api/briefs"]
    N --> O["MongoDB Atlas stores the brief"]
```

---

## 6. System Architecture

| Component | Responsibility |
| --- | --- |
| **React frontend** (`frontend/`) | Captures input, validates it in the browser, calls the backend over JSON/HTTP, normalises the response, renders the requirements board, questions, and checklist, and offers Copy, Save, New Brief, and Clear actions. |
| **Node.js + Express backend** (`backend/`) | Validates requests, applies rate limits, CORS, Helmet security headers, and compression; constructs prompts; orchestrates the AI call; validates and normalises AI output; exposes brief CRUD; and handles errors centrally. |
| **AI provider integration** (`src/services/ai.service.js`) | A REST adapter supporting four providers (`openai`, `gemini`, `anthropic`, `openai-compatible`) selected through `LLM_PROVIDER`. Adds timeouts, retries with backoff, a concurrency limiter, and a circuit breaker. |
| **Gemini API** | The default configured provider. The backend calls `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` directly over HTTPS with the server-side API key in the `x-goog-api-key` header. |
| **MongoDB Atlas** | Persists saved briefs through Mongoose. If `MONGODB_URI` is not configured or the connection is unavailable, brief endpoints return `503 DATABASE_UNAVAILABLE` while analysis still works. |
| **REST API communication** | JSON over HTTP. In development, the Vite dev server proxies `/api/*` to `http://localhost:5000`. In production, the frontend calls the backend origin set in `VITE_API_BASE_URL` and the backend allows the frontend origin via `FRONTEND_URL`. |

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        UI["React SPA<br/>Vite + Tailwind CSS"]
    end

    subgraph API["Node.js + Express backend"]
        MW["Helmet, CORS, rate limiting,<br/>request validation"]
        RT["REST routes<br/>/api/analyze, /api/briefs, /api/health"]
        SV["Analysis, validation,<br/>prompt and brief services"]
    end

    AI["AI provider REST API<br/>(Gemini generateContent)"]
    DB[("MongoDB Atlas<br/>via Mongoose")]

    UI -->|"JSON over HTTP<br/>Vite dev proxy in development"| RT
    RT --> MW --> SV
    SV -->|"HTTPS with server-side API key"| AI
    SV -->|"Mongoose queries"| DB
```

Secrets stay on the backend: the browser never receives `LLM_API_KEY` or `MONGODB_URI`, and it never calls the AI provider or MongoDB directly.

---

## 7. Technology Stack

Only technologies actually present in the repository are listed.

### Frontend

| Technology | Version (`frontend/package.json`) | Use |
| --- | --- | --- |
| React | `^18.3.1` | UI library |
| React DOM | `^18.3.1` | DOM renderer |
| Vite | `^5.4.11` | Build tool and dev server |
| `@vitejs/plugin-react` | `^4.3.4` | React plugin for Vite |
| Tailwind CSS | `^3.4.16` | Styling |
| PostCSS | `^8.4.49` | CSS processing |
| Autoprefixer | `^10.4.20` | Vendor prefixes |

Plain JavaScript (ES Modules, `.js`/`.jsx`) with JSDoc typedefs for the brief contract. No TypeScript, router, or state-management library.

### Backend

| Technology | Version (`backend/package.json`) | Use |
| --- | --- | --- |
| Node.js | `>=20.19.0` (`engines`) | Runtime, ES Modules |
| Express | `^4.21.2` | HTTP server and routing |
| Zod | `^4.6.7` | Request and AI output validation |
| Helmet | `^8.0.0` | Security headers |
| CORS | `^2.8.5` | Origin allow-listing |
| `express-rate-limit` | `^7.5.0` | Rate limiting |
| Compression | `^1.8.2` | Gzip response compression |
| dotenv | `^16.4.7` | Environment configuration |
| Mongoose | `^9.13.6` | MongoDB modelling and CRUD |
| Supertest (dev) | `^7.0.0` | API tests |
| Node test runner (`node --test`) | built-in | Test execution |

### AI Integration

| Technology | Use |
| --- | --- |
| Native `fetch` REST adapter (`src/services/ai.service.js`) | Calls the configured provider's HTTPS API and requests JSON output. |
| Gemini API (`LLM_PROVIDER=gemini`) | Default provider. Calls `generateContent` with `generationConfig` containing `responseMimeType: "application/json"`, a constrained-decoding `responseJsonSchema` built by `buildGeminiResponseJsonSchema()`, `temperature: 0.1`, and `maxOutputTokens` (`GEMINI_MAX_OUTPUT_TOKENS`, 8192). Code-fallback model: `gemini-2.0-flash` (used only when `LLM_MODEL` is unset). |
| OpenAI, Anthropic, OpenAI-compatible | Also supported through the same adapter via `LLM_PROVIDER`, `LLM_API_KEY`, `LLM_MODEL`, and `LLM_BASE_URL`. |

The adapter is implemented with native `fetch`; no AI provider SDK is listed in `backend/package.json`.

### Database

| Technology | Use |
| --- | --- |
| MongoDB Atlas (or any reachable MongoDB) | Stores saved briefs. |
| Mongoose | Schema, subdocuments, indexes, and CRUD. |

### Development and Deployment Tools

| Tool | Use |
| --- | --- |
| Vite dev server | Serves the frontend at `http://localhost:5173` and proxies `/api` to the backend. |
| `node --watch-path=src` | Backend development auto-reload (`npm run dev`); watches only `backend/src` so changes inside `node_modules` do not restart the server. `npm run dev:all` uses plain `node --watch` as a fallback for platforms without `--watch-path` support. |
| Render | `render.yaml` defines a single Node web service for the backend. |
| Git / GitHub | Version control and collaboration. |

---

## 8. Project Structure

```text
BriefReady/
├── backend/
│   ├── scripts/
│   │   ├── benchmark.js                 # Local benchmark with mocked AI and in-memory store
│   │   └── verify-live.js               # Live verification of AI + MongoDB configuration
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js              # Mongoose connection, status, and redacted logging
│   │   │   └── env.js                   # Central environment parsing and limits
│   │   ├── controllers/
│   │   │   ├── analysis.controller.js   # POST /api/analyze handler
│   │   │   ├── brief.controller.js      # Brief CRUD handlers
│   │   │   └── health.controller.js     # Public health and protected health details
│   │   ├── middleware/
│   │   │   ├── error.middleware.js      # Central error handler and 404 handler
│   │   │   ├── rateLimit.middleware.js  # General and analysis rate limiters
│   │   │   ├── requestContext.middleware.js
│   │   │   └── validate.middleware.js   # Zod validation for body, query, params
│   │   ├── models/
│   │   │   └── Brief.js                 # Mongoose brief schema and indexes
│   │   ├── routes/
│   │   │   ├── analysis.routes.js
│   │   │   ├── brief.routes.js
│   │   │   └── health.routes.js
│   │   ├── services/
│   │   │   ├── ai.service.js            # Provider adapter, retries, circuit breaker
│   │   │   ├── analysis.service.js      # Analysis orchestration + validation retries
│   │   │   ├── brief.service.js         # MongoDB CRUD
│   │   │   ├── prompt.service.js        # System/user prompts and delimiter neutralising
│   │   │   └── validation.service.js    # Zod + verbatim-evidence validation
│   │   ├── utils/
│   │   │   ├── apiResponse.js
│   │   │   ├── appError.js
│   │   │   ├── circuitBreaker.js
│   │   │   ├── concurrencyLimiter.js
│   │   │   ├── logger.js                # Structured logging with redaction
│   │   │   └── metrics.js
│   │   ├── validators/
│   │   │   ├── analysis.schema.js       # Analyze request + AI output schemas
│   │   │   └── brief.schema.js          # Brief create/update/param/query schemas
│   │   ├── app.js                       # Express app assembly
│   │   └── server.js                    # Startup, timeouts, graceful shutdown
│   ├── tests/
│   │   ├── ai-qa.suite.test.js
│   │   ├── analysis.api.test.js
│   │   ├── briefs.api.test.js
│   │   ├── integration.contract.test.js
│   │   ├── reliability.test.js
│   │   ├── security.test.js
│   │   └── validation.test.js
│   ├── .env.example
│   ├── package.json
│   └── README.md
├── frontend/
│   ├── public/
│   │   └── briefready-logo.jpeg
│   ├── src/
│   │   ├── components/
│   │   │   ├── landing/
│   │   │   │   ├── HeroSection.jsx
│   │   │   │   └── WorkflowOverview.jsx
│   │   │   ├── layout/
│   │   │   │   ├── Footer.jsx
│   │   │   │   └── Navbar.jsx
│   │   │   ├── results/
│   │   │   │   ├── ClarificationQuestions.jsx
│   │   │   │   ├── DeliverablesChecklist.jsx
│   │   │   │   └── ResultsSection.jsx
│   │   │   ├── ui/
│   │   │   │   ├── Badge.jsx
│   │   │   │   ├── BrandLogo.jsx
│   │   │   │   ├── Button.jsx
│   │   │   │   ├── Icons.jsx
│   │   │   │   └── SectionHeader.jsx
│   │   │   └── workspace/
│   │   │       ├── RequirementColumn.jsx
│   │   │       ├── RequirementInputForm.jsx
│   │   │       ├── RequirementsBoard.jsx
│   │   │       ├── SavedBriefsSection.jsx
│   │   │       └── StatusBanner.jsx
│   │   ├── config/
│   │   │   └── env.js                   # Reads VITE_* variables into APP_CONFIG
│   │   ├── hooks/
│   │   │   └── useBriefAnalysis.js      # Workspace state, API calls, save/reset logic
│   │   ├── services/
│   │   │   └── briefApi.js              # fetch wrappers, payload mapping, errors
│   │   ├── types/
│   │   │   └── briefContract.js         # JSDoc types and response normaliser
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── README.md
├── render.yaml                          # Render blueprint for the backend web service
└── README.md
```

> **Notes on repository state**
>
> - The running backend uses `analysis.routes.js` → `analysis.controller.js` → `analysis.service.js` → `ai.service.js`. Six legacy duplicate files (`src/config/gemini.js`, `src/services/analysisService.js`, `src/controllers/analysisController.js`, `src/routes/analysisRoutes.js`, `src/prompts/analysisPrompt.js`, `src/schemas/analysisSchema.js`) remain in the repository but are not imported by the active application flow and do not affect the running server. The supported Gemini configuration is `LLM_PROVIDER=gemini` with `LLM_API_KEY` and `LLM_MODEL`.
> - Both `frontend/` and `backend/README.md` use `VITE_API_BASE_URL` (backend origin, without `/api`).
> - This root README tracks the active source code directly.

---

## 9. Getting Started

### Prerequisites

| Requirement | Notes |
| --- | --- |
| Node.js `20.19.0` or newer | Required by `backend/package.json` (`engines`) and sufficient for the Vite 6 frontend. Node 20 LTS or newer recommended. |
| npm | Ships with Node.js. |
| MongoDB | A MongoDB Atlas cluster or local MongoDB instance for Save Brief. Optional for analysis-only development. |
| AI provider API key | A Gemini API key (default), or a key for OpenAI, Anthropic, or an OpenAI-compatible endpoint. Required for `POST /api/analyze`. |
| Git | To clone the repository. |

### 1. Clone the repository

```bash
git clone <repository-url> BriefReady
cd BriefReady
```

Replace `<repository-url>` with the repository URL; the local folder name is up to you.

### 2. Install dependencies

```bash
cd backend
npm install
```

```bash
cd ../frontend
npm install
```

### 3. Configure environment variables

Backend:

```bash
cd ../backend
cp .env.example .env          # macOS / Linux / Git Bash
```

```powershell
cd ..\backend
Copy-Item .env.example .env   # Windows PowerShell
```

Edit `backend/.env` and set at least:

```env
LLM_PROVIDER=gemini
LLM_API_KEY=<your-gemini-api-key>
LLM_MODEL=gemini-2.0-flash
MONGODB_URI=<your-mongodb-connection-string>
FRONTEND_URL=http://localhost:5173
```

Frontend (optional for local development): with `VITE_API_BASE_URL` empty, the Vite dev proxy forwards `/api` to `http://localhost:5000`.

```bash
cd ../frontend
cp .env.example .env          # optional
```

See [Environment Variables](#10-environment-variables) for all options.

### 4. Start the backend

```bash
cd backend
npm run dev
```

The backend listens on **http://localhost:5000** by default. `npm run dev` runs `node --watch-path=src src/server.js`, so it restarts only when files under `backend/src` change (not `node_modules`). If your Node version/platform does not support `--watch-path`, use `npm run dev:all` (`node --watch src/server.js`). For a non-watch run, use `npm start`.

Verify it is up:

```bash
curl http://localhost:5000/api/health
```

The response reports `database.connected` and `ai.configured`. If the AI provider is not configured, `/api/analyze` returns `503 AI_UNAVAILABLE`; if MongoDB is not configured, `/api/briefs` returns `503 DATABASE_UNAVAILABLE`, but the server still starts.

### 5. Start the frontend

In a second terminal:

```bash
cd frontend
npm run dev
```

Vite serves the app at **http://localhost:5173**.

### Local URLs

| Service | URL |
| --- | --- |
| Frontend (Vite dev server) | http://localhost:5173 |
| Backend API | http://localhost:5000 |
| Health check | http://localhost:5000/api/health |
| Vite proxy target | `/api/*` → `http://localhost:5000` |

> In development, the browser calls `/api/analyze` and `/api/briefs` on port 5173, and Vite forwards them to the backend. This avoids browser CORS issues locally. The proxy only applies to `npm run dev`; production builds need `VITE_API_BASE_URL`.

---

## 10. Environment Variables

### Backend variables

Values are read in `backend/src/config/env.js`; placeholders are from `backend/.env.example`. **Never commit real values.**

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | HTTP server port. |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test`. Controls CORS defaults, HSTS, and test behaviour. |
| `TRUST_PROXY` | No | `1` in production, `false` in development | Express `trust proxy` setting. Needed behind Render/Railway/Cloud Run so rate limiting sees the real client IP. |
| `FRONTEND_URL` | Production: Yes | `http://localhost:5173`, `http://127.0.0.1:5173` in development; empty in production | Comma-separated allowed browser origins. Trailing slashes are stripped. `*` is rejected in production; use HTTPS origins. |
| `MONGODB_URI` | For `/api/briefs` | `""` | MongoDB Atlas or local MongoDB connection string. |
| `LLM_PROVIDER` | For `/api/analyze` | `""` | `gemini`, `openai`, `anthropic`, or `openai-compatible`. The example file sets `gemini`. |
| `LLM_API_KEY` | For `/api/analyze` | `""` | Provider API key. Used only on the server. |
| `LLM_MODEL` | No | Code fallback (see Description) | Model override. When unset/empty, the adapter falls back in code to `gemini-2.0-flash` (gemini), `gpt-4o-mini` (openai, openai-compatible), or `claude-3-5-sonnet-latest` (anthropic); when set, it overrides that fallback. |
| `LLM_BASE_URL` | For `openai-compatible` | Provider default | Custom provider base URL. Must use `https://` in production. Default Gemini base: `https://generativelanguage.googleapis.com/v1beta`. |
| `LLM_TIMEOUT_MS` | No | `60000` | Per-attempt provider request timeout in milliseconds. |
| `LLM_TOTAL_BUDGET_MS` | No | `110000` (capped at `115000`) | Overall deadline across all validation and transient retries for one analysis. |
| `LLM_MAX_RETRIES` | No | `2` | Validation retry attempts after invalid AI output (`0`–`3`). |
| `LLM_PROVIDER_MAX_RETRIES` | No | `2` | Retries for transient provider errors such as 429/5xx (`0`–`3`). Timeouts and permanent 4xx errors are not retried. |
| `LLM_BACKOFF_BASE_MS` | No | `400` | Base delay for exponential backoff with jitter. |
| `LLM_MAX_CONCURRENCY` | No | `5` | Maximum concurrent AI provider calls. |
| `LLM_MAX_QUEUE` | No | `10` | Maximum queued AI calls waiting for a concurrency slot. |
| `LLM_CIRCUIT_FAILURE_THRESHOLD` | No | `5` | Consecutive provider failures before the circuit breaker opens. |
| `LLM_CIRCUIT_RESET_MS` | No | `30000` | Circuit breaker cooldown before trying again. |
| `METRICS_API_KEY` | No | `""` | Enables `GET /api/health/details`. When empty, that route returns `404`. Send the key as `x-metrics-key` or `Authorization: Bearer`. |
| `MONGO_MAX_POOL_SIZE` | No | `10` | Mongoose connection pool maximum. |
| `MONGO_MIN_POOL_SIZE` | No | `1` | Mongoose connection pool minimum. |
| `MONGO_MAX_IDLE_MS` | No | `30000` | Maximum idle time for pooled connections. |
| `MONGO_QUERY_TIMEOUT_MS` | No | `5000` | `maxTimeMS` applied to brief queries. |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` (15 minutes) | Rate-limit window for `/api`. |
| `RATE_LIMIT_MAX_REQUESTS` | No | `100` | General requests per window per IP. |
| `ANALYZE_RATE_LIMIT_MAX_REQUESTS` | No | `20` | `POST /api/analyze` requests per window per IP. |

### Gemini provider configuration

Gemini is configured entirely through the generic provider variables:

```env
LLM_PROVIDER=gemini
LLM_API_KEY=<your-gemini-api-key>
LLM_MODEL=gemini-2.0-flash
# LLM_BASE_URL can be left empty to use the default Gemini endpoint
```

At runtime the backend calls:

```text
POST https://generativelanguage.googleapis.com/v1beta/models/{LLM_MODEL}:generateContent
Header: x-goog-api-key: <LLM_API_KEY>
```

> Do not configure `GEMINI_API_KEY` or `GEMINI_MODEL`. Those legacy names are not read by the running server; always use `LLM_PROVIDER=gemini`, `LLM_API_KEY`, and `LLM_MODEL`.

### Frontend variables

Read in `frontend/src/config/env.js` at build time. Values are compiled into the browser bundle and are **public** — never put secrets in `VITE_*` variables.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | No locally; **Yes** for a production frontend on a different origin | `""` | Backend **origin** only, e.g. `http://localhost:5000` or `https://your-backend.onrender.com`. Trailing slashes are stripped. Do **not** append `/api`; the app appends `/api/analyze` and `/api/briefs`. Empty means relative requests through the Vite dev proxy or same origin. |
| `VITE_ANALYZE_ENDPOINT` | No | `/api/analyze` | Analysis endpoint path appended to `VITE_API_BASE_URL`. A leading `/` is added if missing. |
| `VITE_REQUEST_TIMEOUT_MS` | No | `150000` | Browser request timeout for analysis and save requests. Keep it above the backend's analysis budget (capped at 120 s) so the browser does not abort first. |

Example frontend production configuration:

```env
VITE_API_BASE_URL=https://your-backend.onrender.com
VITE_ANALYZE_ENDPOINT=/api/analyze
VITE_REQUEST_TIMEOUT_MS=150000
```

Frontend variables are baked in at build time; rebuild and redeploy after changing them.

---

## 11. API Documentation

Base path: `/api`. All responses are JSON with the envelope `{ "success": true, "data": ... }` or `{ "success": false, "code": "...", "message": "..." }`.

### Endpoint summary

| Method | Path | Implemented by backend | Called by frontend |
| --- | --- | --- | --- |
| `POST` | `/api/analyze` | Yes | Yes |
| `POST` | `/api/briefs` | Yes | Yes (`Idempotency-Key`) |
| `GET` | `/api/briefs` | Yes | Yes (wrapper in `briefApi.js`) |
| `GET` | `/api/briefs/:id` | Yes | Yes (wrapper in `briefApi.js`) |
| `PATCH` | `/api/briefs/:id` | Yes | Yes (`If-Unmodified-Since`) |
| `DELETE` | `/api/briefs/:id` | Yes | Yes (wrapper in `briefApi.js`) |
| `GET` | `/api/health` | Yes | No |
| `GET` | `/api/health/details` | Yes | No |

The frontend (`frontend/src/components/workspace/SavedBriefsSection.jsx` and `frontend/src/services/briefApi.js`) calls all analysis and brief CRUD endpoints (`POST /api/analyze`, `POST /api/briefs` with `Idempotency-Key`, `GET /api/briefs`, `GET /api/briefs/:id`, `PATCH /api/briefs/:id` with `If-Unmodified-Since`, and `DELETE /api/briefs/:id`).

### `POST /api/analyze`

Analyses raw project requirements through the configured AI provider with strict validation. Rate limited by `ANALYZE_RATE_LIMIT_MAX_REQUESTS`.

**Request body**

```json
{
  "title": "Portfolio Website",
  "requirements": "Create a modern portfolio website with three sections and finish ASAP."
}
```

- `requirements` (string, required): non-empty, max 20,000 characters.
- `title` (string or null, optional): trimmed; empty becomes `null`; max 120 characters.
- Unknown extra fields in the request body are stripped by the schema.

**Success — `200 OK`**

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

The example values are illustrative; real items come from the AI response after validation.

**Error responses**

| HTTP | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Missing/empty/too-long `requirements`, or invalid `title`. |
| `400` | `BAD_JSON` | Malformed JSON body. |
| `400` | `PAYLOAD_TOO_LARGE` | Body exceeds 256 KB. |
| `403` | `CORS_FORBIDDEN` | Browser origin not in `FRONTEND_URL`. |
| `429` | `RATE_LIMITED` | Analysis rate limit exceeded. |
| `500` | `ANALYSIS_FAILED` | AI output failed strict validation after all retries. |
| `503` | `AI_UNAVAILABLE` | Provider not configured, unreachable, timed out, rate-limited upstream, or circuit breaker open. |

```json
{
  "success": false,
  "code": "AI_UNAVAILABLE",
  "message": "The AI analysis provider is temporarily overloaded or unavailable. Please try again shortly."
}
```

### `POST /api/briefs`

Saves a brief to MongoDB. Body is validated by `createBriefSchema`.

**Request body** (frontend sends exactly these fields)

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

- `originalRequest` is required (non-empty, max 20,000 characters).
- `summary` defaults to `""`; arrays default to `[]`.
- An optional `finalBrief` string (max 50,000 characters) is accepted by the schema but is not sent by the frontend.
- Optional header `Idempotency-Key` (max 128 characters): replaying the same key returns the previously stored brief instead of creating a duplicate.

**Responses**

- `201 Created` — `{ "success": true, "data": { ...saved brief with id, createdAt, updatedAt } }`
- `200 OK` — `{ "success": true, "data": { ...existing brief } }` when an `Idempotency-Key` replays an earlier save.
- `400 VALIDATION_ERROR` — schema validation failure.
- `503 DATABASE_UNAVAILABLE` — MongoDB not configured or unreachable.

### `GET /api/briefs`

Lists saved briefs, newest first.

**Query parameters**

| Parameter | Default | Rules |
| --- | --- | --- |
| `page` | `1` | Integer ≥ 1 |
| `limit` | `10` | Integer 1–50 |
| `search` | `""` | Case-insensitive title search, max 120 characters |

**Response — `200 OK`**

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "665f1c2a9b3e4d5f6a7b8c9d",
        "_id": "665f1c2a9b3e4d5f6a7b8c9d",
        "title": "Portfolio Website",
        "originalRequest": "Create a modern portfolio website with three sections and finish ASAP.",
        "summary": "A portfolio website with three sections is requested.",
        "confirmed": [],
        "unclear": [],
        "missing": [],
        "clarificationQuestions": [],
        "deliverables": [],
        "finalBrief": "",
        "createdAt": "2026-01-01T10:00:00.000Z",
        "updatedAt": "2026-01-01T10:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 1,
      "totalPages": 1
    }
  }
}
```

`idempotencyKey` is never included in responses. Errors: `400 VALIDATION_ERROR`, `503 DATABASE_UNAVAILABLE`.

### `GET /api/briefs/:id`

Returns one brief by MongoDB ObjectId.

- `200 OK` — `{ "success": true, "data": { ...brief } }`
- `400 INVALID_ID` — `id` is not a 24-character hex ObjectId.
- `404 NOT_FOUND` — no brief with that ID.
- `503 DATABASE_UNAVAILABLE` — MongoDB unavailable.

### `PATCH /api/briefs/:id`

Updates editable fields. `originalRequest` is immutable and is not accepted by the update schema.

**Editable fields** (at least one required): `title`, `summary`, `confirmed`, `unclear`, `missing`, `clarificationQuestions`, `deliverables`, `finalBrief`.

**Optional header** `If-Unmodified-Since`: the brief's `updatedAt` value. If the brief was modified since then, the update is rejected with `409 CONFLICT`.

**Responses**

- `200 OK` — `{ "success": true, "data": { ...updated brief } }`
- `400 VALIDATION_ERROR` — no editable fields, invalid field values, or unknown fields.
- `400 INVALID_ID` — invalid ObjectId.
- `404 NOT_FOUND` — brief not found.
- `409 CONFLICT` — brief was modified by another session.
- `503 DATABASE_UNAVAILABLE` — MongoDB unavailable.

### `DELETE /api/briefs/:id`

Deletes a brief by ObjectId.

- `200 OK` — `{ "success": true, "data": { "id": "...", "deleted": true } }`
- `400 INVALID_ID` — invalid ObjectId.
- `404 NOT_FOUND` — brief not found.
- `503 DATABASE_UNAVAILABLE` — MongoDB unavailable.

### `GET /api/health`

Public, minimal health check. Excluded from the general rate limiter and from compression.

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "briefready-backend",
    "version": "1.0.0",
    "uptimeSeconds": 42,
    "timestamp": "2026-01-01T10:00:00.000Z",
    "database": { "connected": true },
    "ai": { "configured": true }
  }
}
```

### `GET /api/health/details`

Internal observability endpoint, disabled unless `METRICS_API_KEY` is set.

- `404 NOT_FOUND` — `METRICS_API_KEY` is empty.
- `401 UNAUTHORIZED` — missing or incorrect key (send `x-metrics-key` or `Authorization: Bearer <key>`).
- `200 OK` — database pool/status, AI provider name and model, circuit breaker and concurrency snapshots, and in-process metrics.

### Common error codes

| HTTP | Code | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid request body, query, or params |
| `400` | `BAD_JSON` | Malformed JSON body |
| `400` | `INVALID_ID` | Invalid MongoDB ObjectId |
| `400` | `PAYLOAD_TOO_LARGE` | Body exceeded the 256 KB limit |
| `401` | `UNAUTHORIZED` | Invalid or missing metrics key on `/api/health/details` |
| `403` | `CORS_FORBIDDEN` | Browser origin not allowed |
| `404` | `NOT_FOUND` | Route or brief not found |
| `409` | `CONFLICT` | `If-Unmodified-Since` mismatch on update |
| `429` | `RATE_LIMITED` | Rate limit exceeded |
| `500` | `ANALYSIS_FAILED` | AI output failed validation after retries |
| `500` | `INTERNAL_ERROR` | Unexpected server error |
| `503` | `AI_UNAVAILABLE` | AI provider unconfigured, unavailable, timed out, or circuit open |
| `503` | `DATABASE_UNAVAILABLE` | MongoDB not configured or unreachable |

---

## 12. AI Integration and Validation

### How the Gemini API is integrated

`backend/src/services/ai.service.js` contains a provider adapter selected by `LLM_PROVIDER`. For `gemini` it sends a `POST` request to `${LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta"}/models/${model}:generateContent` with:

- `x-goog-api-key` header carrying `LLM_API_KEY` (server-side only),
- `systemInstruction` containing the BriefReady system prompt,
- a single user message containing the project title and the untrusted request text,
- `generationConfig` of `temperature: 0.1`, `responseMimeType: "application/json"`, `responseJsonSchema`, and `maxOutputTokens` (`GEMINI_MAX_OUTPUT_TOKENS`, 8192).

The `responseJsonSchema` is built by `buildGeminiResponseJsonSchema()`, which converts `aiAnalysisOutputSchema` to JSON Schema and passes it through `sanitizeJsonSchemaForGemini()`. The sanitizer recursively removes `$schema`, `default`, and the length-bound keywords `maxItems`, `minItems`, `minLength`, and `maxLength` from the schema sent to Gemini. These length bounds greatly increased the schema's complexity and could exceed the state limit of Gemini's constrained-decoding serving (`400 INVALID_ARGUMENT: too many states for serving`). These bounds remain fully enforced by backend validation (`aiAnalysisOutputSchema` via `validation.service.js`), so the output contract is unchanged.

The same adapter also supports OpenAI, Anthropic, and OpenAI-compatible endpoints. In production, a non-HTTPS `LLM_BASE_URL` is refused.

The model's reply is JSON text constrained by `responseJsonSchema`; the backend still extracts and parses it and validates it strictly before trusting it.

### Requirement extraction

`backend/src/services/prompt.service.js` defines the system prompt (isolated from controllers). It instructs the model to act as a strict requirements analyst, wraps the user's request in `<USER_PROJECT_REQUEST>` tags, and neutralises any closing delimiter tags inside the user's own text so the request cannot break out of its data block and act as instructions.

`backend/src/services/analysis.service.js` orchestrates the call:

1. Build the user prompt (on retries, append the previous validation errors).
2. Call the configured provider.
3. Validate the output with `validateAnalysisOutput`.
4. If validation fails and retries remain, try again with the specific errors listed for the model to fix.
5. If all attempts fail, respond `500 ANALYSIS_FAILED`.

### The three requirement categories

| Category | Meaning | Evidence required |
| --- | --- | --- |
| **Confirmed** | Explicitly stated in the request. | Yes — verbatim quote from the original request. |
| **Unclear** | Present in the request but vague, ambiguous, incomplete, contradictory, or lacking a concrete definition. Has a `reason`. | Yes — verbatim quote from the original request. |
| **Missing** | An important decision for this project that the request does not address. Has a `reason`. | No evidence, because it is not in the text. |

The prompt also requires unique IDs (`R1, R2, …` across all three categories, `Q1, Q2, …` for questions, `D1, D2, …` for deliverables), priorities of `High`, `Medium`, or `Low`, and `completed: false` for every deliverable.

### How evidence is linked to the original request

`backend/src/services/validation.service.js` checks every `evidence` string in `confirmed` and `unclear`:

1. **Exact substring match** in `originalRequest`, preferred.
2. **Whitespace-normalised match** if the exact substring is not found — runs of whitespace are collapsed for matching and the exact original span is returned.
3. Anything else is rejected, so paraphrased or fabricated evidence fails validation.

Evidence must also be substantive: at least 2 characters and containing a letter or digit. The returned brief carries the exact slice from the original request as the evidence.

### How missing information is identified

The prompt instructs the model to classify important unanswered decisions as `missing` and never to describe them as something the client requested. Validation supports this by rejecting a confirmed item whose `details` contain missing/assumption language (for example "not specified", "assumed", "assuming", "TBD") and by rejecting a confirmed or unclear item that duplicates a missing item's title.

### Clarification questions and deliverables

- **Clarification questions** are generated by the model with `context`, `priority`, and `relatedRequirementId`. Validation rejects duplicate questions (ignoring trailing punctuation) and rejects a `relatedRequirementId` that does not match any requirement ID across the three categories.
- **Deliverables** are generated with `title`, `description`, and `phase` (for example Planning, Design, Development, Testing, Deployment). Validation requires `completed: false` on initial analysis; the backend always returns `completed: false` in the normalised result.

### What backend validation does and does not guarantee

Validation enforces:

- Exact JSON schema and strict objects (no unexpected fields) via Zod.
- Maximum 100 items per array, summary max 5,000 characters.
- Unique IDs within each array; requirement IDs unique across `confirmed`, `unclear`, and `missing`.
- Unique normalised titles within arrays.
- Verbatim evidence for every confirmed and unclear item.
- No confirmed item described with missing/assumption language.
- Valid question priorities and valid requirement references.
- `completed: false` for all deliverables.

Validation reduces hallucinated or unsupported content and prevents malformed output from reaching the UI, but it does **not** guarantee that the AI's classification is correct in every case. A verbatim quote can still be real while the model's explanation of it is imperfect. The brief is a structured starting point for review, not a replacement for human judgment.

---

## 13. Database Design

BriefReady uses MongoDB (MongoDB Atlas in deployment) through Mongoose. The schema is defined in `backend/src/models/Brief.js`. Brief persistence is optional at runtime: without `MONGODB_URI` the API still serves `/api/analyze` and `/api/health`, and brief routes return `503 DATABASE_UNAVAILABLE`.

### What is stored

- One MongoDB document per saved brief in the `briefs` collection.
- The original request text (immutable after creation), the optional title, and a summary.
- The three requirement categories with their evidence and reasons.
- Clarification questions and deliverables.
- Optional `finalBrief` text and an optional idempotency key.
- `createdAt` and `updatedAt` timestamps.

### Brief document structure

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | MongoDB identifier. Responses also include `id` as a string. |
| `title` | String \| null | Optional, max 120 characters. |
| `originalRequest` | String | Required and **immutable**, max 20,000 characters. |
| `summary` | String | Default `""`, max 5,000 characters. |
| `confirmed` | Array | Confirmed requirement subdocuments. |
| `unclear` | Array | Unclear requirement subdocuments. |
| `missing` | Array | Missing requirement subdocuments. |
| `clarificationQuestions` | Array | Question subdocuments. |
| `deliverables` | Array | Deliverable subdocuments. |
| `finalBrief` | String | Default `""`, max 50,000 characters. Not sent by the frontend. |
| `idempotencyKey` | String | Optional, max 128 characters. Hidden from all API responses. |
| `createdAt`, `updatedAt` | Date | Added by Mongoose timestamps. |

### Subdocument fields

| Subdocument | Fields |
| --- | --- |
| Confirmed requirement | `id` (required), `title` (required), `details`, `category`, `evidence` (required) |
| Unclear requirement | `id`, `title`, `details`, `category`, `evidence` (required), `reason` |
| Missing requirement | `id`, `title`, `details`, `category`, `reason` |
| Clarification question | `id`, `question`, `priority` (`High` \| `Medium` \| `Low`, required), `context`, `relatedRequirementId` |
| Deliverable | `id`, `title`, `description`, `phase`, `completed` (Boolean, default `false`) |

Subdocuments do not get their own `_id` values. Indexes exist on `createdAt` (descending), `updatedAt` (descending), `title`, and a unique sparse index on `idempotencyKey`.

### CRUD operations

| Operation | Service function | Behaviour |
| --- | --- | --- |
| Create | `createBrief` | Validates the database connection, checks `idempotencyKey` for a replay, creates the document, returns a sanitised object. Concurrent duplicate keys are handled via a duplicate-key retry lookup. |
| List | `listBriefs` | Filters by escaped case-insensitive title regex, sorts by `createdAt` descending, applies pagination, returns `items` and `pagination`. |
| Read | `getBriefById` | Finds by ObjectId, throws `404 NOT_FOUND` if missing. |
| Update | `updateBriefById` | Copies only allowed fields, never `originalRequest`; supports an `If-Unmodified-Since` style `updatedAt` filter and returns `409 CONFLICT` if the document changed; uses `runValidators`. |
| Delete | `deleteBriefById` | Deletes by ObjectId, returns `{ id, deleted: true }`, or `404`. |

All queries use `maxTimeMS` from `MONGO_QUERY_TIMEOUT_MS`. `idempotencyKey` is stripped from responses before they leave the service.

---

## 14. Error Handling and Reliability

| Mechanism | Implementation | Verified behaviour |
| --- | --- | --- |
| **Request validation** | `validate.middleware.js` + Zod schemas in `validators/` | Validates body, query, and params; returns the first issue message with `400 VALIDATION_ERROR`, or `INVALID_ID` for a bad `:id` param. |
| **Payload limits** | `express.json({ limit: '256kb' })`, Zod max lengths | Oversized bodies return `400 PAYLOAD_TOO_LARGE`; requirements are capped at 20,000 characters and arrays at 100 items. |
| **Malformed JSON** | Error middleware | Returns `400 BAD_JSON`. |
| **AI provider error handling** | `classifyProviderHttpFailure` in `ai.service.js` | Maps 401/403, 404, 400, 429, 503, and other statuses to safe `AI_UNAVAILABLE` messages; upstream error text is redacted and length-limited. |
| **Timeout handling** | Per-attempt `AbortController` in `fetchWithTimeout`; server `requestTimeout` computed from retry and backoff settings, capped at 120 s | Timed-out provider calls return `503 AI_UNAVAILABLE` and are not retried at the provider layer. Client disconnects abort the upstream call. |
| **Retry behaviour** | Two separate retry loops | Provider-level retries for transient errors (`408`, `429`, `5xx`) with exponential backoff and jitter (`LLM_PROVIDER_MAX_RETRIES`). Validation-level retries feed validation errors back to the model (`LLM_MAX_RETRIES`). Permanent 4xx errors and timeouts are not retried. |
| **Rate limiting** | `express-rate-limit` in `rateLimit.middleware.js` | General `/api` limit (default 100 per 15 minutes per IP) and stricter analysis limit (default 20 per 15 minutes per IP). Health path and test environment are skipped. |
| **Circuit breaker and concurrency limit** | `utils/circuitBreaker.js`, `utils/concurrencyLimiter.js` | Opens after a threshold of provider failures to fast-fail; bounds concurrent provider calls and queue size. |
| **Database error handling** | `brief.service.js`, `database.js` | Returns `503 DATABASE_UNAVAILABLE` when disconnected or on network/timeout errors, `400 INVALID_ID` for cast errors, and `400 VALIDATION_ERROR` for Mongoose validation failures. Missing MongoDB does not stop the server from starting. |
| **API response validation** | `validation.service.js` + frontend `briefContract.js` | Backend validates the AI output before responding. The frontend independently checks the response shape, rejects non-JSON payloads, and requires non-empty evidence on Confirmed/Unclear items. |
| **Centralised error handling** | `error.middleware.js` | Converts known errors to the standard envelope; unexpected errors return a generic `500 INTERNAL_ERROR` without stack traces. |
| **Log redaction** | `utils/logger.js` | Redacts MongoDB URIs, bearer tokens, and provider key patterns from log output. |
| **Graceful shutdown** | `server.js` | Handles `SIGINT`/`SIGTERM`, closes the HTTP server and database connection, with a forced-exit timer. |
| **Request tracing** | `requestContext.middleware.js` | Propagates `X-Request-Id` and logs one structured line per request. |

---

## 15. Testing and Verification

### Backend automated tests

The backend uses the built-in Node test runner with Supertest. All tests use mocked AI responses and an in-memory brief store — no paid API calls or live database are required.

```bash
cd backend
npm test
```

| Test file | Scope |
| --- | --- |
| `tests/analysis.api.test.js` | `POST /api/analyze` contract, null title, empty/missing requirements, malformed JSON, AI failure, validation retries, exhausted retries, health response, CORS allow/block. |
| `tests/briefs.api.test.js` | Brief CRUD flow with an in-memory store (including `originalRequest` and title preservation rules), invalid ObjectId handling, and real `503 DATABASE_UNAVAILABLE` when MongoDB is disconnected. |
| `tests/validation.test.js` | JSON extraction, verbatim evidence acceptance and rejection, whitespace and CRLF normalisation, duplicate IDs, priorities, unknown references, `completed: true` rejection, missing-language rejection, prompt-injection delimiter neutralising. |
| `tests/reliability.test.js` | Circuit breaker states, transient retry with backoff, redacted upstream error extraction, retry caps, concurrency limits, abort handling, `X-Request-Id` and health details protection, idempotency and conflict handling, gzip compression. |
| `tests/security.test.js` | Log redaction, nested metadata sanitising, oversized array rejection, Helmet headers, payload size limit, `render.yaml` sanity checks. |
| `tests/ai-qa.suite.test.js` | 22 simulated project requests across categories with mocked valid and adversarial LLM outputs. |
| `tests/ai.gemini.test.js` | Gemini request building: `responseJsonSchema` sanitisation (no `maxItems`/`minItems`/`minLength`/`maxLength` sent to Gemini), required fields/enums intact, response text extraction, truncation handling. |
| `tests/ai.reliability-budget.test.js` | Overall retry budget (`LLM_TOTAL_BUDGET_MS`) enforcement and reliability behaviour across provider and validation retries. |
| `tests/frontend.briefApi.test.js` | Frontend API helper (`frontend/src/services/briefApi.js`) exercised from the backend suite with Vite env stubbed: request construction, error mapping, and response handling. |
| `tests/integration.contract.test.js` | Frontend/backend contract: backend brief payloads accepted by the frontend `normalizeAnalysisResponse` normalizer. |
| `tests/prompt.test.js` | Prompt service: spelling/typo rules, verbatim-evidence isolation, injection-delimiter neutralising, and classification guidance. |

Optional scripts:

| Command | Purpose |
| --- | --- |
| `npm run test:watch` | Watch-mode tests. |
| `npm run benchmark` | Local benchmark with mocked AI and an in-memory store. The script uses a POSIX `NODE_ENV=production` prefix, so run it from a POSIX-style shell. |
| `npm run verify:live` | End-to-end verification against the live configured AI provider and MongoDB. Requires valid credentials and network access. |

### Frontend verification

- **No dedicated frontend test runner or lint script exists** in `frontend/package.json` (no component/browser tests). The frontend API helper is covered by `backend/tests/frontend.briefApi.test.js` in the backend suite, and the frontend/backend payload contract is covered by `backend/tests/integration.contract.test.js`.
- Build verification is available and checks imports, JSX compilation, Tailwind/PostCSS processing, and bundling:

```bash
cd frontend
npm run build
```

### Manual verification

With the backend configured (AI provider and, ideally, MongoDB) and the frontend running:

1. Submit empty requirements → inline error and warning banner.
2. Submit fewer than 20 trimmed characters → remaining-character message and blocked submit.
3. Submit a real request → loading banner and skeleton cards, then the requirements board, questions, and checklist populate.
4. Check the overview counts, distribution bar, evidence quotes, explanations, and filter tabs.
5. Toggle deliverables → progress bar and count update.
6. Click **Copy Brief** → paste elsewhere to confirm all sections are present.
7. Click **Save Brief** → "Saving..." then "Saved"; confirm the document exists via `GET http://localhost:5000/api/briefs?page=1&limit=10` or MongoDB Atlas. Clicking Save again on the same analysis is blocked.
8. Click **New Brief** → form and results clear, the page scrolls to the input, and Project Title receives focus.
9. Stop the backend and submit → "Backend service unavailable" feedback with typed text preserved.
10. Resize to mobile width → layout stacks and the mobile navigation works.

---

## 16. Deployment

Deployment is split: the backend is a Render web service defined in `render.yaml`; the frontend is a static Vite build that can be hosted on any static host.

### Backend on Render

`render.yaml` defines one service:

| Setting | Value |
| --- | --- |
| Type | `web` |
| Name | `briefready-backend` |
| Runtime | `node` |
| Root directory | `backend` |
| Plan | `free` |
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Auto deploy | `true` |

Environment variables declared in the blueprint:

| Variable | Value in `render.yaml` |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `10000` |
| `TRUST_PROXY` | `1` |
| `MONGODB_URI` | Set in the dashboard (`sync: false`) |
| `FRONTEND_URL` | Set in the dashboard (`sync: false`) |
| `LLM_PROVIDER` | Set in the dashboard (`sync: false`) |
| `LLM_API_KEY` | Set in the dashboard (`sync: false`) |
| `LLM_MODEL` | Set in the dashboard (`sync: false`) |
| `LLM_BASE_URL` | Set in the dashboard (`sync: false`) |

`LLM_TIMEOUT_MS`, retry, circuit-breaker, rate-limit, and pool settings are optional and use the defaults listed in [Environment Variables](#10-environment-variables). Set `LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-2.0-flash`, a Gemini key in `LLM_API_KEY`, the Atlas URI in `MONGODB_URI`, and the deployed frontend origin in `FRONTEND_URL` (HTTPS, comma-separated for multiple origins).

### Frontend deployment

The frontend is a static build (`npm run build` → `dist/`). No frontend hosting configuration (such as a `vercel.json`, `netlify.toml`, or a second Render service) is present in the repository. Standard static-host settings:

| Setting | Value |
| --- | --- |
| Root directory | `frontend` |
| Install command | `npm ci` (or `npm install`) |
| Build command | `npm run build` |
| Publish/output directory | `dist` |
| Node version | `20.19+` (matches the backend requirement; Vite 6 needs 20+) |

Set `VITE_API_BASE_URL` to the deployed backend origin (without `/api`) in the host's build environment **before building**, because Vite bakes `VITE_*` values into the bundle.

### MongoDB Atlas network access

1. Create an Atlas cluster and a database user with read/write access (for example limited to the `briefready` database).
2. Under **Network Access**, allow your Render service's outbound IPs. If static outbound IPs are unavailable, `0.0.0.0/0` can be used temporarily for a demo, but it is not recommended for production.
3. Put the connection string in `MONGODB_URI` in the Render dashboard. URL-encode special characters in the password.

### CORS configuration

In production, set `FRONTEND_URL` to the deployed frontend origin, for example `https://your-frontend.example.com`. The backend compares the browser `Origin` header against this comma-separated list after stripping trailing slashes. Wildcards (`*`) are rejected in production, and requests with an unlisted origin receive `403 CORS_FORBIDDEN`. `TRUST_PROXY=1` ensures rate limiting sees the client IP behind Render's proxy.

### Post-deployment verification

- `GET https://<backend-domain>/api/health` returns `200` with `database.connected: true` and `ai.configured: true`.
- Analysis from the deployed frontend succeeds and the browser Network tab shows requests to `<backend-origin>/api/analyze` with valid CORS headers.
- **Save Brief** returns success and the brief is visible through `/api/briefs` or MongoDB Atlas.
- The browser bundle and network traffic contain no `LLM_API_KEY` or `MONGODB_URI`.

---

## 17. Security Considerations

| Area | What is in place |
| --- | --- |
| **Secret management** | `LLM_API_KEY`, `MONGODB_URI`, and `METRICS_API_KEY` are read only by the backend. The frontend never receives them and cannot call the AI provider or MongoDB directly. |
| **`.env` files must not be committed** | `backend/.gitignore` ignores `.env` and `.env.*` while allowing `!.env.example`. `frontend/.gitignore` ignores only `.env`, `.env.local`, and `.env.*.local` (no `.env.*` rule and no `.env.example` exception; no root `.gitignore` exists). Only placeholder examples should be committed — never commit a real credential file. |
| **Public `VITE_*` variables** | Vite inlines `VITE_*` values into the browser bundle. Only non-secret configuration such as the backend origin belongs there. Never prefix secrets with `VITE_`. |
| **Backend-side validation** | Zod validates every request body, query, and param. Frontend checks (such as the 20-character minimum) are convenience only and can be bypassed by calling the API directly. |
| **CORS restrictions** | Origins are allow-listed via `FRONTEND_URL`; wildcards are rejected in production; disallowed origins get `403 CORS_FORBIDDEN`. Credentials are disabled. |
| **Request limits** | 256 KB JSON body limit; 20,000-character requirements; 120-character title; 100-item array caps. |
| **Rate limiting** | 100 general requests and 20 analysis requests per 15 minutes per IP by default. `TRUST_PROXY` must be set behind a reverse proxy to identify the real client. |
| **API key protection** | Provider keys are sent only in server-to-provider HTTPS requests. Non-HTTPS `LLM_BASE_URL` values are refused in production. Structured logs redact URIs and key patterns. |
| **Prompt-injection handling** | The user's text is wrapped in `<USER_PROJECT_REQUEST>` delimiters, closing delimiter tags inside it are neutralised, and the system prompt tells the model to treat that content as data, never instructions. |
| **HTTP headers** | Helmet sets security headers; `x-powered-by` is disabled; HSTS is enabled in production. |
| **Error responses** | Unexpected errors return a generic message without stack traces or internal details. |
| **No authentication** | `/api/briefs` operates on a shared collection. Anyone who can reach the API can list, modify, or delete saved briefs. Do not store private or sensitive project data until authentication and ownership are added. |

---

## 18. Current Limitations and Future Improvements

### Current limitations

- **No user authentication or ownership.** All briefs are in one shared collection; there are no accounts, and brief endpoints are not restricted per user.
- **Generated results are mostly read-only in the UI.** Project title and deliverable completion checkboxes are editable and persisted via `PATCH /api/briefs/:id`, while individual requirement items, clarification questions, and summary cannot yet be edited inline; the editable elements are the pre-analysis input fields, the saved brief's project title, and the deliverable completion checkboxes.
- **The unsaved workspace is in-memory only.** The current (unsaved) analysis lives in React state (nothing is stored in `localStorage`/`sessionStorage`); after a page refresh, reopen a persisted brief from the **Saved Briefs** section instead.
- **Duplicate-save protection is per analysis/session.** Within one analysis, the frontend prevents duplicate saves (synchronous guard, analysis signature, and a retained `Idempotency-Key` reused on retries). A fresh analysis of identical text is intentionally saved as a new brief.
- **No dedicated frontend test runner or lint script.** The frontend API helper and payload contract are tested from the backend suite (`frontend.briefApi.test.js`, `integration.contract.test.js`); component/browser behaviour still relies on the production build and manual checks.
- **AI quality depends on the provider and model.** Validation blocks malformed output and fabricated quotes, but classification quality and the usefulness of questions and deliverables still require human review.
- **The provider must be configured separately.** Out of the box, without `LLM_PROVIDER` and `LLM_API_KEY`, `POST /api/analyze` returns `503 AI_UNAVAILABLE`.
- **No streaming responses.** Analysis is a single request/response; the UI waits with loading states until the full brief arrives.
- **Legacy unused files remain in the backend source tree** (listed in [Project Structure](#8-project-structure)). They are not imported and do not affect the running server, but they add confusion — for example `config/gemini.js` references an uninstalled package.

### Completed functionality (implemented today)

- AI requirement analysis with strict anti-hallucination validation (`POST /api/analyze`).
- Save Brief to MongoDB with duplicate-submission protection (`Idempotency-Key`).
- Project-title editing for a saved brief (Save Update via `PATCH`, with cancel/restore).
- Deliverable checklist completion persisted to the saved brief via serialized `PATCH` updates with optimistic concurrency (`If-Unmodified-Since`).
- Saved Briefs section: list, search by title, reopen, and delete previously saved briefs (wired to `GET`/`DELETE /api/briefs`).

### Future improvements (planned, not yet implemented)

- Inline editing of generated requirements, questions, and summary before saving (title editing and deliverable toggles are already supported — see above).
- User authentication and per-user ownership of briefs — briefs are currently shared in one collection; do not store sensitive data in this demo.
- Live AI quality benchmarks across providers and models, and more provider options.
- Additional validation coverage and an automated frontend test setup.

Items under "Future improvements" are not implemented today and should not be treated as existing features.

---

## 19. Team Rocket

| Member | Role |
| --- | --- |
| **Jahnavi** | Team Lead, Frontend Development and Database Integration |
| **Sneha** | AI Integration |
| **Dheeraj** | Backend Development and Database |
| **Gunjan** | Frontend UI and Styling |
| **Hasini** | AI Output Validation |
| **Praharsha** | End-to-End Testing, Documentation and Deployment Support |

Built for **CodeWarriors India 2026**.

---

## 20. Conclusion

BriefReady turns vague project requests into structured, evidence-backed briefs. By separating confirmed requirements from unclear and missing ones — and by refusing to present assumptions as requirements — it helps clients and developers start projects from the same understanding.

The application pairs a focused React workspace with a hardened Node.js and Express backend, a configurable AI adapter (with Gemini as the default provider; `gemini-2.0-flash` is the in-code fallback model when `LLM_MODEL` is unset), strict backend validation of AI output, and optional MongoDB persistence with save, title editing, persisted deliverable checklists, and a Saved Briefs section for reopening saved work. BriefReady is a solid foundation for clearer conversations at the start of every project, with clear next steps for inline editing of generated items and user authentication (briefs are shared in the current demo — see Limitations).
