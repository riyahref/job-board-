"""How well a set of skills covers a requirement. Shared by matching, gap analysis and search."""
from dataclasses import dataclass
from typing import Mapping

from app.services.skills.taxonomy import Taxonomy

# Design weights. They order kinds of evidence; they were not fitted to hiring outcomes.
DIRECT = 1.0
IMPLIED = 0.8  # FastAPI implies Python.
RELATED = 0.25  # Vue is adjacent to React, but is not React.
RELATED_SEVERAL = 0.4  # Two or more adjacent skills.

DEMONSTRATED = 1.0
LISTED_ONLY = 0.85  # Named, but no job or project shows it in use.


@dataclass(frozen=True)
class Coverage:
    status: str  # matched | implied | related | missing
    credit: float
    via: tuple[str, ...] = ()


MISSING = Coverage("missing", 0.0)


def cover_skill(skill_id: str, strengths: Mapping[str, float], taxonomy: Taxonomy) -> Coverage:
    """`strengths` maps each skill the candidate has to an evidence factor in (0, 1]."""
    implied = [(s, sid) for sid, s in strengths.items() if (k := taxonomy.get(sid)) and skill_id in k.implies]
    strength, via = max(implied, default=(0.0, ""))
    if skill_id in strengths:
        own = strengths[skill_id]
        if strength > own:
            # Python in the skills list plus FastAPI at work: the framework shows the language in use.
            return Coverage("matched", DIRECT * strength, (skill_id, via))
        return Coverage("matched", DIRECT * own, (skill_id,))
    if implied:
        return Coverage("implied", IMPLIED * strength, (via,))

    target = taxonomy.get(skill_id)
    if target is None:
        return MISSING
    related = sorted((sid for sid in strengths if sid in target.related), key=lambda sid: (-strengths[sid], sid))
    if related:
        base = RELATED_SEVERAL if len(related) > 1 else RELATED
        return Coverage("related", base * strengths[related[0]], tuple(related))
    return MISSING


def cover_options(options: list[str], strengths: Mapping[str, float], taxonomy: Taxonomy) -> Coverage:
    """Any one option satisfies the requirement, so the best one counts."""
    return max((cover_skill(o, strengths, taxonomy) for o in options), key=lambda c: c.credit, default=MISSING)
