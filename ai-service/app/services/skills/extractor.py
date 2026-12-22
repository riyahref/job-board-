"""Finds canonical skills in text and normalizes single skill labels.

Matching is literal and longest-first, so "React Native" never yields "React" and
"JavaScript" never yields "Java". Aliases that are also ordinary words ("Go",
"Express", "Spring") only count when written like a technology in a skill-like position.
"""
import re
from dataclasses import dataclass
from functools import lru_cache

from app.services.skills.taxonomy import clean_term, get_taxonomy

MAX_LINE_CHARS = 2000

# ".net" is left out of the bare-domain list on purpose: it would swallow "ASP.NET".
URL_OR_EMAIL = re.compile(
    r"(?:https?://|www\.)\S+"
    r"|\b[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}"
    r"|\b[\w-]{1,63}(?:\.[\w-]{1,63}){0,3}\.(?:com|org|dev|io|in|ai|me|app)(?:/\S*|\b(?![\w.]))",
    re.IGNORECASE,
)
PHONE = re.compile(r"\+?\d[\d\s\-()]{7,18}\d")

NEGATION_BEFORE = re.compile(
    r"\b(?:no|without|never|lacks?|lacking|not|don't|doesn't|haven't|hasn't|isn't)\b(?:\W+\w+){0,5}?\W*$",
    re.IGNORECASE,
)
NEGATION_CUE = re.compile(
    r"\b(?:experience|knowledge|exposure|familiar\w*|used?|using|worked|know|background|requir\w*|need\w*|skills?)\b",
    re.IGNORECASE,
)
NEGATION_AFTER = re.compile(
    r"^[^.;,]{0,25}\b(?:(?:is|are)\s+)?not\s+(?:required|needed|necessary|expected)\b", re.IGNORECASE
)

# Icons used as bullets or decoration.
SYMBOLS = re.compile("[\u2190-\u21ff\u2300-\u2bff\ufe0f\U0001f000-\U0001faff]")

PRECEDES = re.compile(
    r"(?:^|[,;:/|•·()\[\]&+\-–*]|\b(?:in|with|using|and|or|of|on|to|from|via|like|including|know|learn|"
    r"is|are|uses?|used|wrote|the|also|both|a|an|our|new|such\s+as))\s*$",
    re.IGNORECASE,
)
FOLLOWS = re.compile(
    r"^\s*(?:$|[,;/|•·()\[\]&+–]|[.:](?:\s|$)|-(?:based|powered)\b|"
    r"(?:and|or|with|for|on|developers?|development|engineers?|programming|services?|microservices?|"
    r"backends?|servers?|applications?|apps?|apis?|framework|components?|jobs?|pipelines?|middleware|"
    r"endpoints?|scripts?|modules?|versions?|queries|containers?|after|before|because|when|while|where|which|"
    r"skills|knowledge|is|as|experience|frontends?|hooks|projects?|codebase|clusters?|charts?|dashboards?|alerts?|chatbots?|systems?)\b)",
    re.IGNORECASE,
)
# Written like "the Node version": the noun alone shows a technology is meant.
TECH_NOUN_AFTER = re.compile(r"^\s+(?:versions?|endpoints?|scripts?|codebase|modules?|queries|containers?)\b", re.IGNORECASE)
# "Built React pages", "wrote Jest tests": a verb of making, the tool, then something made in software. Both sides are
# needed, because "built express lanes" and "planted Cypress trees" have only one of them.
MADE_WITH_BEFORE = re.compile(
    r"\b(?:built|build|building|wrote|write|writing|developed|developing|created|creating|maintained|maintaining|added|"
    r"adding|shipped|shipping|migrated|migrating|refactored|refactoring|automated|automating|debugged|debugging|"
    r"tested|testing|designed|designing|implemented|implementing|deployed|deploying|tuned|tuning|optimi[sz]ed|"
    r"fixed|fixing|converted|ported|rewrote|rebuilt|reviewed)\s+$",
    re.IGNORECASE,
)
SOFTWARE_NOUN_AFTER = re.compile(
    r"^\s+(?:pages?|screens?|views?|widgets?|components?|hooks|frontends?|backends?|apps?|applications?|apis?|"
    r"services?|microservices?|servers?|middleware|controllers?|tests?|test\s+suites?|suites?|specs|packages?|"
    r"librar(?:y|ies)|modules?|plugins?|scripts?|jobs|pipelines?|workflows?|queries|macros|dashboards?|"
    r"clusters?|containers?|endpoints?|code|codebase)\b",
    re.IGNORECASE,
)
QUALIFIERS = re.compile(
    r"\b(?:developers?|development|frontend|front-end|backend|back-end|programming|framework|library|lib|"
    r"experience|advanced|basic|basics|intermediate|expert|proficient|strong|skills?|knowledge|language|"
    r"engineers?|engineering|design|applications?|apps?|latest|web|the|in|of|with|and|hooks|v?\d+(?:\.\w+)*\+?)(?!\w)|[()]",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Mention:
    skill_id: str
    text: str
    start: int
    end: int
    negated: bool = False


@lru_cache(maxsize=1)
def _scanner() -> re.Pattern:
    aliases = sorted(get_taxonomy().alias_index, key=len, reverse=True)
    body = "|".join(re.escape(a).replace(r"\ ", r"\s+") for a in aliases)
    return re.compile(rf"(?<![A-Za-z0-9_#+.&])(?:{body})(?![A-Za-z0-9_#+&])", re.IGNORECASE)


def redact_contact_details(text: str) -> str:
    return PHONE.sub("[redacted]", URL_OR_EMAIL.sub("[redacted]", text))


def _mask_links(text: str) -> str:
    """Blank out links and icons, keeping length so offsets still refer to the original line."""
    aliases = get_taxonomy().alias_index
    text = SYMBOLS.sub("•", text)
    return URL_OR_EMAIL.sub(
        lambda m: m.group(0) if clean_term(m.group(0)) in aliases else " " * len(m.group(0)), text
    )


def _written_as_technology(surface: str, skill_name: str, before: str) -> bool:
    if len(surface) == 1:
        return surface.isupper()
    if surface[0].isupper() or surface == skill_name:
        return True
    return bool(re.search(r"\b(?:with|using)\s*$", before, re.IGNORECASE))  # "built with react"


def find_skill_mentions(line: str, *, skill_list: bool = False) -> list[Mention]:
    """Skills mentioned in one line. `skill_list` accepts lower-case ambiguous words."""
    taxonomy = get_taxonomy()
    text = _mask_links(line[:MAX_LINE_CHARS])
    mentions: list[Mention] = []
    for match in _scanner().finditer(text):
        alias = clean_term(match.group(0))
        skill = taxonomy.skills[taxonomy.alias_index[alias]]
        before, after = text[: match.start()], text[match.end():]
        if alias in skill.ambiguous:
            tool_phrase = re.search(r"\b(?:with|using)\s*$", before, re.IGNORECASE) and match.group(0)[0].isupper()
            tool_phrase = tool_phrase or (TECH_NOUN_AFTER.search(after) and match.group(0)[0].isupper())
            tool_phrase = tool_phrase or (
                match.group(0)[0].isupper()
                and MADE_WITH_BEFORE.search(before[-40:])
                and SOFTWARE_NOUN_AFTER.search(after[:40])
            )
            if not tool_phrase and not (PRECEDES.search(before[-40:]) and FOLLOWS.search(after[:40])):
                continue
            if not skill_list and not _written_as_technology(match.group(0), skill.name, before):
                continue
        mentions.append(
            Mention(skill.id, match.group(0), match.start(), match.end(), is_negated(before, after))
        )
    return mentions


def is_negated(before: str, after: str) -> bool:
    clause = re.split(r"[.;]|\b(?:but|only)\b", before)[-1]
    return bool(
        (NEGATION_BEFORE.search(clause) and NEGATION_CUE.search(clause + after[:30])) or NEGATION_AFTER.search(after)
    )


def find_custom_skill(line: str, skill_id: str) -> str | None:
    """The text naming a `custom:` skill in a line, if it is there and not negated."""
    words = skill_id.removeprefix("custom:").split("-")
    pattern = r"[\W_]+".join(re.escape(w) for w in words)
    match = re.search(rf"(?<![A-Za-z0-9]){pattern}(?![A-Za-z0-9])", line, re.IGNORECASE)
    if match and not is_negated(line[: match.start()], line[match.end():]):
        return match.group(0)
    return None


def custom_skill_id(label: str) -> str | None:
    slug = re.sub(r"[^a-z0-9+#]+", "-", clean_term(label)).strip("-")
    return f"custom:{slug[:60]}" if slug else None


def normalize_skill(label: str) -> str | None:
    """Canonical id for one skill label, or a `custom:` id when the taxonomy has no match."""
    taxonomy = get_taxonomy()
    term = clean_term(label[:200]).strip(" ,;:-•*").rstrip(".")
    if not term:
        return None
    if term in taxonomy.alias_index:
        return taxonomy.alias_index[term]
    stripped = clean_term(QUALIFIERS.sub(" ", term)).strip(" .,;:-/")
    if stripped in taxonomy.alias_index:
        return taxonomy.alias_index[stripped]
    # "React.js (hooks)": accept only when one skill is present and nothing meaningful is left over.
    ids = {taxonomy.alias_index[clean_term(m.group(0))] for m in _scanner().finditer(term)}
    if len(ids) == 1 and not re.search(r"[a-z0-9]", QUALIFIERS.sub(" ", _scanner().sub(" ", term))):
        return ids.pop()
    return custom_skill_id(label)
