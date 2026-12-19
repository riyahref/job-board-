# HireLens AI Service (`ai-service`)

Dedicated Python FastAPI service for PDF/DOCX extraction, structured resume/job parsing, and explainable compatibility scoring, career gap analysis and concept search. Stateless: it stores nothing.

## Local Run
```powershell
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --port 8000
pytest
```

## Evaluation
```powershell
python -m evaluation.run_eval
```
Synthetic data only. See `docs/phase-4/AI_EVALUATION_FRAMEWORK.md`.

## Changing skills
Edit `app/data/skill_taxonomy.json`, raise its version there and in `src/config/aiVersions.js`, run `pytest`, then reindex with `npm run ai:reindex -- --apply`.
