# Cognify

**See how students think, not just what they answer.**

Cognify is an AI-assisted formative assessment platform for classrooms. Teachers publish a question tied to a concept model. Students explain an idea in their own words. The evidence engine looks for those ideas, asks at most a few follow-up questions when something is missing, and returns feedback about the explanation. Teachers see which ideas the class has shown and which ones are still unclear.

Nothing in the product is a grade.

<p align="center">
  <img src="docs/images/teacher-dashboard.png" alt="Cognify teacher dashboard" width="820" />
</p>

---

## The problem

Most educational platforms track completion, scores, and whether a final answer matches a key. That can hide the reasoning behind a correct or incorrect result. A student may reproduce a procedure without understanding the idea, or may hold a misconception that a single right answer never surfaces.

Teachers need a clearer view of the ideas students actually express.

## The solution

Cognify is built around written explanations and concept evidence:

1. A teacher defines learning objectives and a concept model for an assessment.
2. A student answers in their own words.
3. The evidence pipeline classifies what the explanation shows for each concept.
4. When evidence is thin, Cognify may ask a short follow-up.
5. The student receives feedback about demonstrated ideas, gaps, and next steps.
6. The teacher reviews the transcript, claims, concept evaluations, and class insights.

Cognify does not invent classroom statistics. Insight counts come from stored concept evaluations (including teacher corrections when present).

---

## Features

### Student

- Sign in / register and join a classroom with a join code
- View assignments that are ready, in progress, or completed
- Write an explanation for a published assessment
- Answer optional follow-up probes
- Read concept-focused feedback (not a score)

### Teacher

- Create classrooms and share join codes
- Draft assessments with objectives, concept models, misconceptions, and questions
- Generate a starter concept model (heuristic by default; optional OpenAI)
- Publish assessments and review participation
- Inspect student evidence: transcript, claims, evaluations, and teacher review notes
- View class insights aggregated from evaluations

---

## Screenshots

| Login | Teacher dashboard |
| --- | --- |
| ![Sign in](docs/images/login.png) | ![Teacher dashboard](docs/images/teacher-dashboard.png) |

| Assessment detail | Student evidence |
| --- | --- |
| ![Assessment](docs/images/teacher-assessment.png) | ![Evidence](docs/images/teacher-evidence.png) |

| Student home | Taking an assignment |
| --- | --- |
| ![Student home](docs/images/student-home.png) | ![Take assignment](docs/images/student-take.png) |

| Student feedback |
| --- |
| ![Feedback](docs/images/student-feedback.png) |

Screenshots were captured from a local run of this repository against the seeded Newton’s First Law demo.

---

## Architecture

```mermaid
flowchart LR
  studentUI[StudentUI]
  teacherUI[TeacherUI]
  vite[ReactVite]
  api[FastAPI]
  auth[CookieJWT]
  db[(PostgresNeon)]
  ai[HeuristicOrOpenAI]
  studentUI --> vite
  teacherUI --> vite
  vite --> api
  api --> auth
  api --> db
  api --> ai
```

- FastAPI routes stay thin. Business rules live in `backend/app/services`.
- PostgreSQL tables are SQLAlchemy models with `lazy="raise"`.
- Sessions commit on success and roll back on failure.
- Teachers only see their classrooms and assessments. Students only see classes they joined. Hidden records return **404**.
- Students submit one explanation thread per assessment. The AI pipeline stores claims and concept evaluations and may ask a follow-up or write feedback.
- Student responses never include concept indicators, expected explanations, misconception definitions, or scoring criteria.
- Default evidence engine: heuristic phrase checks. Set `AI_PROVIDER=openai` and `AI_API_KEY` to call a language model; failures fall back to the heuristic engine.

---

## Technology stack

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | React 18, TypeScript, Vite 6 | SPA for teacher and student experiences |
| UI | Tailwind CSS 3, Radix primitives | Layout, forms, dialogs |
| Data fetching | TanStack Query, Zod, React Hook Form | Client state, validation |
| API | FastAPI, Pydantic | HTTP API and request validation |
| Auth | bcrypt, PyJWT, HttpOnly cookie | Password hashing and session tokens |
| Database | PostgreSQL, SQLAlchemy 2 async, Alembic | Persistence and migrations |
| AI | Heuristic engine + optional OpenAI JSON mode | Evidence analysis with structured validation |

---

## Project structure

```text
Cognify/
├── backend/
│   ├── alembic/                 # Database migrations
│   ├── app/
│   │   ├── ai/                  # Evidence pipeline, prompts, providers
│   │   ├── api/routes/          # HTTP routers
│   │   ├── core/                # Config, security, dependencies
│   │   ├── database/            # Engine and session
│   │   ├── models/              # SQLAlchemy tables
│   │   ├── schemas/             # Pydantic DTOs
│   │   └── services/            # Business logic
│   ├── tests/
│   ├── seed.py                  # Idempotent demo data
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── features/
│   │   ├── lib/
│   │   ├── pages/student/
│   │   ├── pages/teacher/
│   │   └── types/
│   └── package.json
├── docs/images/                 # README screenshots
└── scripts/
```

---

## Getting started

### Prerequisites

- Python **3.13**
- Node.js **20+** (npm)
- A PostgreSQL database (Neon is the documented target)

### Clone

```powershell
git clone <your-cognify-repo-url> Cognify
cd Cognify
```

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Fill in `DATABASE_URL` and `JWT_SECRET` in `backend/.env`. Prefer the Neon **direct** host (no `-pooler`). Apply migrations, load the demo, and start the API:

```powershell
alembic upgrade head
python seed.py
uvicorn app.main:app --host 127.0.0.1 --port 8001
```

`GET http://127.0.0.1:8001/api/health` returns `{"status":"ok"}`.

Seed is idempotent. It deletes users whose email ends in `@cognify.dev` or the legacy `@explainback.dev` suffix, then rebuilds demo accounts through the same services and analysis pipeline the app uses. Seeded users, classrooms, and assessments are marked `is_demo`.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api` to `http://127.0.0.1:8001`.

In production set `VITE_API_BASE_URL` to the absolute API origin (no trailing slash). The session cookie is `cognify_session` (HttpOnly). Production uses `SameSite=None` + `Secure` for cross-site hosting; local development keeps Lax.

---

## Demo accounts

Every demo account uses the password `Explain123!`.

| Email | Name | Role |
| --- | --- | --- |
| taylor@cognify.dev | Ms. Taylor | Teacher |
| morgan@cognify.dev | Morgan Ellis | Teacher (separate classes) |
| jordan@cognify.dev | Jordan Lee | Student |
| sam@cognify.dev | Sam Patel | Student |
| riley@cognify.dev | Riley Chen | Student |
| avery@cognify.dev | Avery Brooks | Student |
| quinn@cognify.dev | Quinn Diaz | Student |
| casey@cognify.dev | Casey Nguyen | Student |
| drew@cognify.dev | Drew Alvarez | Student |

Join codes:

- `N1LAW2` — Period 2 Physics (Ms. Taylor). Published task: Newton’s First Law. Draft task: Forces & Motion.
- `P4SCI1` — Period 4 Science (Ms. Taylor).
- `BIOL2A` — Biology 1 (Morgan Ellis).

---

## Environment variables

### Backend (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL URL (`sslmode=require` for Neon) |
| `JWT_SECRET` | Secret for signing session JWTs |
| `JWT_ALGORITHM` | Default `HS256` |
| `JWT_TTL_DAYS` | Session lifetime in days (default `7`) |
| `ENVIRONMENT` | `development`, `production`, or `test` (login rate limits skipped in `test`) |
| `AI_PROVIDER` | `heuristic` (default) or `openai` |
| `AI_API_KEY` | Required when `AI_PROVIDER=openai` |
| `AI_BASE_URL` | OpenAI-compatible base URL |
| `AI_MODEL` | Model name (default `gpt-4o-mini`) |
| `AI_TIMEOUT_SECONDS` | LLM timeout |
| `CORS_ORIGINS` | Comma-separated allowed origins |
| `COOKIE_SECURE` | `true` in production HTTPS |
| `COOKIE_SAMESITE` | Optional override: `lax` / `strict` / `none` |

See [`backend/.env.example`](backend/.env.example).

### Frontend

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Absolute API origin in production; leave empty locally |

See [`frontend/.env.example`](frontend/.env.example).

---

## Testing

From `backend/` with the virtualenv active and `.env` present:

```powershell
pytest
```

Tests use the same database and delete users whose email ends in `@test.example.com`.

Frontend production build (TypeScript check + Vite):

```powershell
cd frontend
npm run build
```

API smoke check while the server is running:

```powershell
Invoke-RestMethod http://127.0.0.1:8001/api/health
```

---

## Security

Implemented in this codebase:

- Passwords hashed with **bcrypt**; registration and password changes reject secrets longer than **72 bytes** (bcrypt’s limit)
- Session JWT stored in an **HttpOnly** cookie (`cognify_session`)
- Mutating requests that carry the session cookie require the custom header `X-Cognify-Requested-With: cognify` (CSRF defense for cross-site cookie setups). Bearer-token clients without a cookie are unaffected
- Role checks on the API (`require_teacher` / `require_student`); unauthorized classroom or assessment access returns **404**
- Login/register rate limiting (in-memory, **per process** — not a distributed limiter)
- Student payloads omit internal concept-model fields
- Secrets belong in `.env` (gitignored); examples ship without credentials

`npm audit` may report advisories in transitive frontend packages that require major upgrades. Review before forcing upgrades.

---

## Roadmap

Planned (not implemented):

- Additional subject packs beyond the Newton’s First Law demo (for example algebraic reasoning tasks)
- Distributed rate limiting for multi-instance deployments
- Formal open-source license selection
---

## Deployment

Source of truth: [Hassan-jamshaid-dev/Cognify](https://github.com/Hassan-jamshaid-dev/Cognify) (default branch `development`).

| Surface | URL |
| --- | --- |
| Frontend (Vercel `cognify-app`) | https://cognify-app-hassan-5f3e.vercel.app |
| API (Vercel `cognify-api`) | https://cognify-api-hassan-5f3e.vercel.app |

Production env (set in Vercel, not in git):

- Frontend: `VITE_API_BASE_URL=https://cognify-api-hassan-5f3e.vercel.app`
- Backend: `CORS_ORIGINS` includes the frontend origin; `COOKIE_SECURE=true`; `ENVIRONMENT=production`

Short names like `cognify-app.vercel.app` / `cognify-api.vercel.app` are already taken on Vercel’s global namespace; this account uses the team-scoped hostnames above. Legacy `explainback-*.vercel.app` aliases may still resolve to the same deployments.

---

## Contribution

Issues and pull requests are welcome. Keep changes focused, avoid committing secrets, and run `pytest` plus `npm run build` before opening a PR.

## License

No license has been specified yet. All rights are reserved by the repository owner until a license is added.

---

## Historical note

This project was previously developed as **ExplainBack**. Active product naming, cookies, demo emails, and UI copy now use **Cognify**. Git history and prior deployment names may still mention ExplainBack.
