# ExplainBack

ExplainBack is a formative assessment app. Teachers publish a question tied to a concept model. Students explain an idea in their own words. The evidence engine looks for those ideas, asks at most a few follow-up questions when something is missing, and gives feedback about the explanation. Teachers see which ideas the class has shown and which ones are still unclear. Nothing in the product is a grade.

## Run the backend

Python 3.13. From the repository root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Fill in `DATABASE_URL` and `JWT_SECRET` in `backend/.env`. The app talks to PostgreSQL on Neon. Apply migrations, load the demo, and start the API:

```powershell
alembic upgrade head
python seed.py
uvicorn app.main:app --host 127.0.0.1 --port 8001
```

`GET http://127.0.0.1:8001/api/health` returns `{"status": "ok"}`.

Alembic uses a synchronous psycopg URL with `sslmode=require`. The API uses asyncpg. Prefer the Neon direct host (no `-pooler`). If that host is unreachable, put the pooler host in `DATABASE_URL` and disable the asyncpg statement cache.

Seed is idempotent. It deletes users whose email ends in `@explainback.dev` and rebuilds them through the same services and analysis pipeline the app uses. Seeded users, classrooms, and assessments are marked `is_demo`.

Tests use the same database and delete users whose email ends in `@test.example.com`:

```powershell
pytest
```

Run pytest from `backend/` so it picks up `.env`.

## Run the frontend

The browser app is a separate Vite project and is expected at `http://localhost:5173`. The API allows credentialed requests from that origin.

```powershell
cd frontend
npm install
npm run dev
```

The frontend calls `/api` paths with cookies (`credentials: "include"`). Locally, Vite proxies `/api` to `http://127.0.0.1:8001`. In production set `VITE_API_BASE_URL` to the absolute API origin (no trailing slash). The session cookie is `explainback_session` (HttpOnly). Production uses `SameSite=None` + `Secure` for cross-site (Vercel → API host); local keeps Lax.

## Demo accounts

Every demo account uses the password `Explain123!`.

| Email | Name | Role |
| --- | --- | --- |
| taylor@explainback.dev | Ms. Taylor | Teacher |
| morgan@explainback.dev | Morgan Ellis | Teacher (separate classes) |
| jordan@explainback.dev | Jordan Lee | Student |
| sam@explainback.dev | Sam Patel | Student |
| riley@explainback.dev | Riley Chen | Student |
| avery@explainback.dev | Avery Brooks | Student |
| quinn@explainback.dev | Quinn Diaz | Student |
| casey@explainback.dev | Casey Nguyen | Student |
| drew@explainback.dev | Drew Alvarez | Student |

Join codes:

- `N1LAW2` — Period 2 Physics (Ms. Taylor). Published task: Newton's First Law. Draft task: Forces & Motion.
- `P4SCI1` — Period 4 Science (Ms. Taylor).
- `BIOL2A` — Biology 1 (Morgan Ellis). No students from Ms. Taylor's classes.

## Architecture

- FastAPI routes are thin. Business rules live in `backend/app/services`.
- PostgreSQL tables are SQLAlchemy models. Relationships are `lazy="raise"`, so routes load what they return.
- A request session commits on success and rolls back when a request fails.
- Teachers only see their classrooms and assessments. Students only see classes they joined. If a record exists but the caller must not know, the API returns 404.
- Students submit one explanation per assessment. The first answer is stored against the first question. The pipeline in `app/ai` reads the combined explanation, stores claims and concept evaluations, and either asks a follow-up or writes feedback. Earlier evaluation rounds stay in the database with `is_final` cleared. A teacher review can correct the status used for counts; it does not rewrite the original reasoning.
- Student responses do not include concept indicators, expected explanations, misconception definitions, or scoring criteria.
- The default evidence engine is heuristic (phrase checks against the concept model). Set `AI_PROVIDER=openai` and `AI_API_KEY` to call a language model. If that call fails, the heuristic engine is the fallback.

## Environment variables

Set these in `backend/.env`. Names only:

- `DATABASE_URL`
- `JWT_SECRET`
- `JWT_ALGORITHM`
- `JWT_TTL_DAYS`
- `ENVIRONMENT` (`development` or `test`; login rate limits are skipped when this is `test`)
- `AI_PROVIDER` (`heuristic` by default, or `openai`)
- `AI_API_KEY`
- `AI_BASE_URL`
- `AI_MODEL`
- `AI_TIMEOUT_SECONDS`
- `CORS_ORIGINS` (comma-separated origins; include the Vercel URL in production)
- `COOKIE_SECURE` (`true` in production)
- `COOKIE_SAMESITE` (optional override: `lax` / `strict` / `none`; production defaults to `none` when secure)

Frontend (Vercel / Vite):

- `VITE_API_BASE_URL` (absolute API origin in production; empty locally)

## Deploy

Production (current):

- App: https://explainback-six.vercel.app
- API: https://explainback-api.vercel.app (`GET /api/health`)

**Frontend (Vercel)** — from `frontend/`:

```powershell
npx vercel --yes --prod
```

Set project env `VITE_API_BASE_URL` to the API HTTPS origin, then redeploy. `vercel.json` rewrites all routes to `index.html` for React Router.

**Backend (hosted FastAPI)** — currently on Vercel as project `explainback-api` (native FastAPI runtime). Set the same env names as local production. Cross-site cookies use `SameSite=None` + `Secure` when `COOKIE_SECURE=true` / `ENVIRONMENT=production`.

**Render** — `render.yaml` and `backend/Procfile` are ready. Render requires a card on file even for the free plan (`need_payment_info` / HTTP 402). After billing is added and `render login`:

```powershell
render services create --name explainback-api --type web_service --repo https://github.com/Hassan-jamshaid-dev/Explainback --branch development --runtime python --plan free --root-directory backend --build-command "pip install -r requirements.txt" --start-command "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port `$PORT" --health-check-path /api/health --confirm -o json
```

Then point frontend `VITE_API_BASE_URL` and backend `CORS_ORIGINS` at the new hosts and redeploy.
