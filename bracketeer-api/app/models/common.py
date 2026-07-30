"""Shared enums and document helpers."""
from datetime import datetime, timezone
from enum import Enum
from typing import Any

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException, status
from pydantic import BaseModel, ConfigDict


class Role(str, Enum):
    admin = "admin"
    organizer = "organizer"
    player = "player"


class ParticipantType(str, Enum):
    team = "team"
    player = "player"


class TournamentFormat(str, Enum):
    round_robin = "round_robin"
    single_elimination = "single_elimination"
    double_elimination = "double_elimination"
    swiss = "swiss"
    groups_knockout = "groups_knockout"
    ladder = "ladder"


class TournamentStatus(str, Enum):
    draft = "draft"
    ready = "ready"
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"


class MatchStatus(str, Enum):
    pending = "pending"      # waiting on a feeder match
    scheduled = "scheduled"
    live = "live"
    completed = "completed"
    walkover = "walkover"
    bye = "bye"


class Stage(str, Enum):
    group = "group"
    league = "league"
    main = "main"          # winners bracket / knockout
    losers = "losers"
    grand_final = "grand_final"
    third_place = "third_place"


class ApiModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, use_enum_values=True)


def now() -> datetime:
    return datetime.now(timezone.utc)


def to_object_id(value: str, field: str = "id") -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError) as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Invalid {field}: {value}") from exc


def serialize(doc: Any) -> Any:
    """Recursively turn ObjectId into str and rename _id -> id."""
    if isinstance(doc, list):
        return [serialize(d) for d in doc]
    if isinstance(doc, ObjectId):
        return str(doc)
    if isinstance(doc, dict):
        out: dict[str, Any] = {}
        for key, value in doc.items():
            out["id" if key == "_id" else key] = serialize(value)
        return out
    return doc


def slugify(value: str) -> str:
    cleaned = "".join(c.lower() if c.isalnum() else "-" for c in value.strip())
    while "--" in cleaned:
        cleaned = cleaned.replace("--", "-")
    return cleaned.strip("-") or "item"
