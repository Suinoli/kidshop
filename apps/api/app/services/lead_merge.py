"""Non-destructive merging of shop leads from multiple sources.

Best-practice rules
-------------------
- **Identity**: leads are matched by normalised phone (then email, then name).
- **No destructive overwrite**: existing non-empty fields are kept; blanks are
  filled from the incoming snapshot.
- **Aliases**: if two sources disagree on the name, the canonical name stays in
  ``Lead.name`` and the incoming name is appended to notes as an alias.
- **Tags**: union (case-insensitive) with gender-conflict protection so a lead
  never gets both ``man`` and ``women``. Tags are never truncated mid-word.
- **Stage**: monotonic progression only (new → contacted → qualified →
  converted/lost); imports never downgrade a lead.
- **Notes**: append-only, de-duplicated lines prefixed with the source name so
  provenance and conflicting values are preserved.
- **Provenance**: the original ``source`` is kept; later sources are recorded in
  notes as ``Also seen from: <source>``.
"""

from __future__ import annotations

import re

from app.models import Lead
from app.services.common import clean
from app.services.customer_tags import normalize_tags

MAX_TAGS_TEXT = 255
GENDER_TAGS = {"man", "women"}
STAGE_RANK = {
    "new": 0,
    "contacted": 1,
    "qualified": 2,
    "converted": 3,
    "lost": 4,
}

_PLACEHOLDER_NAME_PATTERNS = (
    re.compile(r"^\+?\d[\d\s().-]{6,}$"),
    re.compile(r"^(sda\s+contact\s+\d+|sda\s+lead\s+\d+)$", re.IGNORECASE),
    re.compile(r"^(platform\s+lead\s*#?\d+|lead\s*#?\d+)$", re.IGNORECASE),
    re.compile(r"^(unknown|unnamed|no\s+name)$", re.IGNORECASE),
)


def is_placeholder_name(value: object) -> bool:
    text = clean(value)
    if not text or text.lower() == "unknown":
        return True
    return any(pattern.match(text) for pattern in _PLACEHOLDER_NAME_PATTERNS)


def _note_lines(value: object) -> list[str]:
    return [line.strip() for line in str(value or "").splitlines() if line.strip()]


def _format_source_line(source: str, message: str) -> str:
    source = clean(source)
    return f"[{source}] {message}" if source else message


def append_note_lines(existing: object, additions: list[str]) -> tuple[str | None, int]:
    """Append unique note lines, preserving the existing note text/order."""
    lines = _note_lines(existing)
    seen = {line.lower() for line in lines}
    added = 0
    for addition in additions:
        for line in _note_lines(addition):
            key = line.lower()
            if key in seen:
                continue
            lines.append(line)
            seen.add(key)
            added += 1
    return ("\n".join(lines) or None), added


def fit_tags_text(
    tags: list[str], limit: int = MAX_TAGS_TEXT
) -> tuple[str | None, list[str]]:
    """Fit tags into the legacy comma-separated column without cutting a tag."""
    kept: list[str] = []
    seen: set[str] = set()
    length = 0
    for tag in normalize_tags(tags):
        key = tag.lower()
        if key in seen:
            continue
        addition = len(tag) + (2 if kept else 0)
        if length + addition > limit:
            break
        kept.append(tag)
        seen.add(key)
        length += addition
    return (", ".join(kept) or None), kept


def _first_gender(tags: list[str]) -> str | None:
    for tag in tags:
        lowered = tag.lower()
        if lowered in GENDER_TAGS:
            return lowered
    return None


def merge_lead_snapshot(
    lead: Lead,
    incoming: dict,
    source: str = "",
    *,
    default_source: str = "csv-import",
) -> dict:
    """Merge an incoming source snapshot into ``lead`` (new or existing).

    ``incoming`` keys (all optional): ``name``, ``phone``, ``email``,
    ``company``, ``city``, ``source``, ``stage``, ``notes``, ``tags``.
    Returns counters used for import reporting.
    """
    stats = {
        "fields_filled": 0,
        "tags_added": 0,
        "notes_added": 0,
        "aliases_added": 0,
    }

    incoming_name = clean(incoming.get("name"))[:255]
    incoming_phone = clean(incoming.get("phone")) or None
    incoming_email = clean(incoming.get("email")) or None
    incoming_company = clean(incoming.get("company")) or None
    incoming_city = clean(incoming.get("city")) or None
    incoming_source = clean(incoming.get("source")) or clean(source) or default_source
    incoming_stage = clean(incoming.get("stage")).lower()
    incoming_notes = incoming.get("notes") or ""
    incoming_tags = normalize_tags(incoming.get("tags"))

    note_additions: list[str] = []

    # ---- Name & aliases -------------------------------------------------
    existing_name = clean(lead.name)
    if incoming_name:
        if not existing_name or is_placeholder_name(existing_name):
            if not is_placeholder_name(incoming_name) or not existing_name:
                if (
                    existing_name
                    and existing_name.lower() != incoming_name.lower()
                    and not is_placeholder_name(existing_name)
                ):
                    note_additions.append(
                        _format_source_line(
                            incoming_source, f'Alias: "{existing_name}"'
                        )
                    )
                    stats["aliases_added"] += 1
                lead.name = incoming_name
                stats["fields_filled"] += 1
        elif (
            not is_placeholder_name(incoming_name)
            and incoming_name.lower() != existing_name.lower()
        ):
            note_additions.append(
                _format_source_line(incoming_source, f'Alias: "{incoming_name}"')
            )
            stats["aliases_added"] += 1

    # ---- Contact & profile fields (fill blanks, never overwrite) --------
    if incoming_phone and not clean(lead.phone):
        lead.phone = incoming_phone
        stats["fields_filled"] += 1
    elif incoming_phone and lead.phone and incoming_phone != lead.phone:
        note_additions.append(
            _format_source_line(incoming_source, f"Alt phone: {incoming_phone}")
        )

    if incoming_email:
        if not lead.email:
            lead.email = incoming_email
            stats["fields_filled"] += 1
        elif incoming_email.lower() != lead.email.lower():
            note_additions.append(
                _format_source_line(incoming_source, f"Alt email: {incoming_email}")
            )

    if incoming_company:
        if not lead.company:
            lead.company = incoming_company
            stats["fields_filled"] += 1
        elif incoming_company.lower() != lead.company.lower():
            note_additions.append(
                _format_source_line(incoming_source, f"Alt company: {incoming_company}")
            )

    if incoming_city:
        if not lead.city:
            lead.city = incoming_city
            stats["fields_filled"] += 1
        elif incoming_city.lower() != lead.city.lower():
            note_additions.append(
                _format_source_line(incoming_source, f"Alt city: {incoming_city}")
            )

    if not clean(lead.name):
        lead.name = (incoming_name or incoming_phone or clean(lead.phone) or "Unknown")[
            :255
        ]

    # ---- Source provenance ---------------------------------------------
    existing_source = clean(lead.source)
    if not existing_source:
        lead.source = incoming_source
        stats["fields_filled"] += 1
    elif incoming_source and incoming_source.lower() != existing_source.lower():
        note_additions.append(f"Also seen from: {incoming_source}")

    # ---- Stage: monotonic progression only -----------------------------
    if incoming_stage in STAGE_RANK:
        existing_stage = clean(lead.stage).lower() or "new"
        if STAGE_RANK[incoming_stage] > STAGE_RANK.get(existing_stage, 0):
            lead.stage = incoming_stage
            stats["fields_filled"] += 1
        elif not clean(lead.stage):
            lead.stage = incoming_stage

    # ---- Tags: union + gender conflict protection ----------------------
    existing_tags = normalize_tags(lead.tags)
    existing_gender = _first_gender(existing_tags)
    incoming_gender = _first_gender(incoming_tags)
    filtered_incoming = list(incoming_tags)
    if existing_gender and incoming_gender and existing_gender != incoming_gender:
        filtered_incoming = [
            tag for tag in filtered_incoming if tag.lower() not in GENDER_TAGS
        ]
        note_additions.append(
            _format_source_line(
                incoming_source,
                f"Gender conflict: {incoming_gender} (kept {existing_gender})",
            )
        )
    merged_tags = normalize_tags([*existing_tags, *filtered_incoming])
    tags_text, final_tags = fit_tags_text(merged_tags)
    lead.tags_text = tags_text
    stats["tags_added"] = max(0, len(final_tags) - len(existing_tags))

    # ---- Notes: append-only, source-prefixed, de-duplicated ------------
    if incoming_notes:
        for line in _note_lines(incoming_notes):
            if line.startswith("["):
                note_additions.append(line)
            else:
                note_additions.append(_format_source_line(incoming_source, line))

    merged_notes, notes_added = append_note_lines(lead.notes, note_additions)
    lead.notes = merged_notes
    stats["notes_added"] = notes_added
    return stats
