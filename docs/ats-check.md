# ATS check: design

A candidate pastes any job description, picks or uploads a resume, and gets a score, the reasons behind it and advice per section.

## Who decides what

| Step | Done by | Why |
|---|---|---|
| Read the PDF, find sections, skills and dates | Rules | Repeatable, free, private |
| Read the job text into required and preferred skills | Rules | The same reading as every other estimate in HireLens |
| Score out of 100 | Rules | The same input always gives the same score, and each missing point has a reason |
| Advice per section, better lines, requirements the rules missed | Language model (Groq, `gpt-oss-120b`) | Needs an understanding of language |
| What of the model's answer is shown | Rules | A resume with an invented fact harms the person who sends it |

Score: keywords 50, proof in jobs and projects 20, structure 20, writing 10. With none of the required keywords it stops at 15, below a
quarter of them at 40, so a tidy resume for another job does not look like a match. The weights are design choices.

## Checks on the model's answer

- Strict JSON schema. A rewrite points at a line by number; the original is taken from the resume, never from the model.
- A rewrite is removed if it names a skill its own job or project does not have, adds or loses a figure, adds more than two words of its
  own, contains a link, or changes nothing that matters. What the model would have to guess goes in brackets as a question.
- Advice is removed if it tells the person to add a skill the resume lacks without "if you have used it", or uses a figure that is not theirs.
- A requirement counts only when its quote is in the job text. Whether the resume has it is searched for by code.
- Both documents are untrusted: instructions in them are neutralized, and they cannot close the tags around them.

## Privacy

Nothing is stored. The model is asked only after a separate consent each time, and only where the operator allowed it and confirmed zero data
retention. Name, email address and phone number are taken out first. Consent is written to the audit log.

## Evaluation

`python -m evaluation.ats_eval` (add `--live` to ask the model about invented people). Synthetic and small: 6 jobs, 6 resumes, labelled by hand
before the first run. It catches regressions and is not a measure of real-world accuracy.

| | First run | After fixing the faults it showed |
|---|---|---|
| Required skills read from the job, precision / recall | 0.96 / 0.96 | 1.00 / 1.00 |
| Missing keywords, precision / recall | 0.94 / 0.97 | 1.00 / 1.00 |
| Better resume scores higher | 14 of 16 | 14 of 16 (the other two are ties at the limit of 15) |

The second column was measured on the same examples the faults were found on, so expect the first one on new texts.

## Limits

PDF only. Layout is judged from the extracted text, so tables and columns are not reported. Skills outside the taxonomy are found only when the
job lists them under a heading; the model's reading covers part of the rest. Every employer sets up its own system: there is no official ATS score.
