# HireLens

A hiring platform that reads a resume beside a job and shows **the line behind every match**. Candidates see why they fit, what is
missing and what to change. Recruiters read applicants with the evidence in front of them. People make every decision.

**Live: [hirelens-11c8.vercel.app](https://hirelens-11c8.vercel.app)**. Choose "Try as candidate" or "Try as recruiter". The free servers sleep, so
the first request can take up to a minute.

![Candidate dashboard](docs/images/dashboard.jpg)

| ATS check | Landing page |
|---|---|
| ![ATS check](docs/images/ats.jpg) | ![Landing page](docs/images/home.jpg) |

## What it does

- **ATS check**: paste any job description, pick or upload a resume. Get a score out of 100, the missing keywords and what to change in each
  section, sorted by what each change is worth.
- **Explained matching**: every skill that counts comes with a quote from the resume. Not found means "not found", never a guess.
- **Search by meaning**: "stopping hackers from breaking into apps" finds the security job, with a small embedding model inside the service.
- **Career gaps, recommendations, talent search**: built on the same evidence.
- **The whole hiring flow**: companies and their verification, jobs, applications, private notes, interviews, notifications, administration
  with an audit log.
- **A public demo** with invented people: one click, no account.

## Architecture

```mermaid
flowchart LR
  W[React website<br/>Vercel] -->|HTTPS, JWT| A[Express API<br/>Render]
  A --> M[(MongoDB Atlas)]
  A --> R[(Redis<br/>rate limits, BullMQ)]
  A -->|shared secret| P[FastAPI AI service<br/>Render]
  A --> C[Cloudinary<br/>private resumes]
  A --> B[Brevo<br/>email]
  P -->|only after consent| G[Groq<br/>gpt-oss-120b]
```

## How the AI is built

**Rules decide, a language model explains, code checks what it wrote.**

| Task | Done by |
|---|---|
| Reading resumes and jobs, skills with evidence, every score | Deterministic Python: repeatable, free, private |
| Search by meaning | Static embeddings inside the service, combined with the skill rules |
| Better resume lines, section advice, explanations, career steps | Groq, strict JSON schema, each time after consent |

Every answer of the model is checked before anyone sees it. A rewritten line is removed if it adds a skill or a figure the resume does not
have; a requirement counts only if its quote is really in the job text. Name, email address and phone number are taken out before anything is
sent. Resumes and job texts are treated as untrusted input. Details: [docs/ats-check.md](docs/ats-check.md).

### Measured results

Synthetic examples, written and labelled by the author before scoring. They are small: they catch regressions and are not a claim about
real-world accuracy.

| Test | Result |
|---|---|
| Everyday job searches, ranking quality (nDCG@5) | 0.536 with rules only, **0.756** with meaning |
| The better of two jobs scores higher | 7 of 10 (4 of 10 before weighting the skill in the title) |
| ATS check: required skills read from unseen job texts | precision 0.96, recall 0.96 on the first run |
| ATS check: the better resume scores higher | 14 of 16 pairs, the other two tie |

Run them with `cd ai-service && python -m evaluation.run_eval` and `python -m evaluation.ats_eval`.

## Run it locally

Everything at once, at http://localhost:3000:

```bash
docker compose up --build
```

Or each part by itself. You need Node 22, Python 3.12, MongoDB and Redis.

```bash
cp .env.example .env                  # fill in MONGO_URI, JWT_SECRET, REDIS_HOST and REDIS_PORT
cp ai-service/.env.example ai-service/.env
npm ci && npm run dev                 # API on port 5000
cd ai-service && pip install -r requirements.txt && uvicorn app.main:app --port 8000 --env-file .env
cd frontend && npm ci && npm run dev  # website on port 5173
```

Without a Groq key the AI service runs with `LLM_PROVIDER=deterministic`: scores and search work, written advice is hidden.

## Tests

| Suite | Command |
|---|---|
| API, unit and integration | `npm test` |
| API with real MongoDB, Redis and AI service | `npm run test:live` (settings in `tests/live/setup.js`) |
| AI service | `cd ai-service && pip install -r requirements-dev.txt && python -m pytest` |
| Website | `cd frontend && npm run typecheck && npm test` |
| Browser, every page at five widths | `npx playwright test -c tests/e2e/playwright.config.ts` (setup in that file) |

GitHub Actions runs all but the browser suite. Render deploys only when they pass.

## Deploy

1. **Render**: create a Blueprint from [render.yaml](render.yaml) and fill in the variables it asks for. `CLIENT_URL` is the address of the
   website without a slash at the end; in production the API does not start with a local one.
2. **Vercel**: import the repository with root directory `frontend`. Set `VITE_API_BASE_URL` to `https://<api>/api/v1` and `VITE_DEMO_MODE` to
   `true`. The address of the API also stands in the security policy in [frontend/vercel.json](frontend/vercel.json).
3. **Demo data**: `npm run demo:seed` shows which database it would write to and asks for a confirmation.
4. **Check it**: `node scripts/check-deploy.js https://<website> https://<api>`

## Known limits

- PDF resumes only. Skills outside the taxonomy are found only when a job lists them under a heading.
- The free servers sleep, so the first request can take up to a minute. Free Redis loses queued work when it restarts; the API queues it again.
- There is no official ATS score. Every employer sets up its own system.

## Licence

[MIT](LICENSE)
