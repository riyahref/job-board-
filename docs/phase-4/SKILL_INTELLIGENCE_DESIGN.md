# Skill Intelligence Design

> Audited in Phase 4.9. Corrections and current behaviour: `docs/phase-4.9/`.

## Taxonomy

`ai-service/app/data/skill_taxonomy.json`, version 2026.12.1, 142 skills. Each skill has:

| Field | Meaning |
|---|---|
| `id`, `name`, `category` | Stable id, display name, one of nine categories (eight technical, one non-technical) |
| `aliases` | Other spellings of the **same** skill |
| `implies` | Having this demonstrates that too (Next.js -> React -> JavaScript) |
| `related` | Adjacent knowledge, never equal (React ~ Vue) |
| `ambiguous` | Aliases that are also ordinary words ("Go", "Spring", "Express") |

Loading fails if an id or alias is duplicated, a reference is unknown, or a skill implies itself. `/ready` loads the file, so a broken taxonomy stops the container from becoming ready.

**To add a skill:** add an entry, raise the version in both places, run `pytest`.

## Rules

- React.js, ReactJS, React and "React frontend" become `react`. Java/JavaScript, C/C++/C#, React/React Native, Angular/AngularJS and SQL/MySQL stay separate. Tests cover both.
- Matching is literal and longest-first. Ambiguous words count only when written like a technology in a skill-like position.
- "No experience with Docker" and "Docker is not required" do not count as Docker.
- Unknown entries in a skills list are kept as `custom:<name>` and shown as "Not recognized". Unknown skills in running prose are **missed**.
- The candidate's own spelling is kept in `matched_text`.

## Evidence and confidence

Every skill carries up to five quotes with the section they came from. Emails, phone numbers and links are removed from quotes.

A skill is credited to a job or project only if that entry's own text mentions it.

| Strongest evidence | Confidence |
|---|---|
| Experience | 0.90 |
| Project | 0.85 |
| Skills list | 0.70 |
| Certification / summary / education / other | 0.65 / 0.60 / 0.55 / 0.50 |

Each further section adds 0.04, up to 0.98. Unrecognized skills are capped at 0.50. These numbers order kinds of evidence. They are not measured probabilities and the interface does not show them as percentages.

## Job requirements

Required: skills the recruiter lists, the job title, and requirement lines without a softening phrase. Preferred: "nice to have", "a plus", "preferred" and similar, and skills only mentioned in the description. "AWS, GCP or Azure" is one requirement that any of the three satisfies. If nothing is stated as required, description skills are used and the result says so. Years are read only when stated, never guessed from seniority.

## Limits

English only. Multi-column PDFs may extract in the wrong order. Scanned PDFs are not readable (no OCR).
