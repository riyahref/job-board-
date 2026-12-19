# Matching Engine Specification — Phase 3

- **Deterministic Formula (`matching_engine.py`, `score_version: 1.0.0-deterministic`):**
  - `overall_score = 0.50 * required_skills + 0.15 * preferred_skills + 0.20 * experience_relevance + 0.15 * project_relevance`
- **Explainability:** Returns matched skills, missing skills (`skill_gaps`), evidence arrays, recommendations, limitations, and a mandatory `decision_support_notice` stating that the score must not be used to automatically reject or shortlist candidates.
