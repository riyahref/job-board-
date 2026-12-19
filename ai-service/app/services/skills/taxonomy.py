"""Versioned skill taxonomy: canonical skills, aliases and relations."""
import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


@dataclass(frozen=True)
class Skill:
    id: str
    name: str
    category: str
    technical: bool
    legacy_bucket: str | None
    aliases: tuple[str, ...]
    ambiguous: frozenset[str]
    implies: frozenset[str]  # Having this skill demonstrates these too (transitive).
    related: frozenset[str]  # Adjacent knowledge, never equivalent (symmetric).


class TaxonomyError(ValueError):
    pass


def clean_term(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip().lower()


class Taxonomy:
    def __init__(self, raw: dict):
        self.version: str = raw["version"]
        entries = raw["skills"]
        ids = [e["id"] for e in entries]
        if len(ids) != len(set(ids)):
            raise TaxonomyError("Duplicate skill ids.")
        known = set(ids)

        direct = {e["id"]: set(e.get("implies", [])) for e in entries}
        related: dict[str, set[str]] = {i: set() for i in ids}
        for entry in entries:
            for field in ("implies", "related"):
                unknown = set(entry.get(field, [])) - known
                if unknown:
                    raise TaxonomyError(f"{entry['id']}.{field} references unknown skills: {sorted(unknown)}")
            for other in entry.get("related", []):
                related[entry["id"]].add(other)
                related[other].add(entry["id"])

        self.skills: dict[str, Skill] = {}
        self.alias_index: dict[str, str] = {}
        for entry in entries:
            sid = entry["id"]
            category = raw["categories"][entry["category"]]
            implied: set[str] = set()
            frontier = list(direct[sid])
            while frontier:
                nxt = frontier.pop()
                if nxt not in implied:
                    implied.add(nxt)
                    frontier.extend(direct[nxt])
            if sid in implied:
                raise TaxonomyError(f"{sid} implies itself.")
            aliases = tuple(dict.fromkeys(clean_term(a) for a in [entry["name"], *entry.get("aliases", [])]))
            ambiguous = frozenset(clean_term(a) for a in entry.get("ambiguous", []))
            if not ambiguous <= set(aliases):
                raise TaxonomyError(f"{sid} marks an unknown alias as ambiguous.")
            for alias in aliases:
                owner = self.alias_index.setdefault(alias, sid)
                if owner != sid:
                    raise TaxonomyError(f"Alias '{alias}' is claimed by both {owner} and {sid}.")
            self.skills[sid] = Skill(
                id=sid,
                name=entry["name"],
                category=entry["category"],
                technical=category["technical"],
                legacy_bucket=category["legacy_bucket"],
                aliases=aliases,
                ambiguous=ambiguous,
                implies=frozenset(implied),
                related=frozenset(related[sid] - implied),
            )

    def get(self, skill_id: str) -> Skill | None:
        return self.skills.get(skill_id)

    def name_of(self, skill_id: str) -> str:
        skill = self.skills.get(skill_id)
        return skill.name if skill else skill_id.removeprefix("custom:").replace("-", " ")

    def category_of(self, skill_id: str) -> str:
        skill = self.skills.get(skill_id)
        return skill.category if skill else "uncategorized"


@lru_cache(maxsize=1)
def get_taxonomy() -> Taxonomy:
    return Taxonomy(json.loads((DATA_DIR / "skill_taxonomy.json").read_text(encoding="utf-8")))


@lru_cache(maxsize=1)
def get_role_profiles() -> dict:
    profiles = json.loads((DATA_DIR / "role_profiles.json").read_text(encoding="utf-8"))
    taxonomy = get_taxonomy()
    for role in profiles["roles"]:
        for entry in role["required"] + role["preferred"]:
            for sid in entry if isinstance(entry, list) else [entry]:
                if sid not in taxonomy.skills:
                    raise TaxonomyError(f"Role {role['id']} references unknown skill {sid}.")
    return profiles
