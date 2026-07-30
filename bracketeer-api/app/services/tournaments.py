"""Persistence helpers that sit between the routes and the fixture generators."""
from __future__ import annotations

import secrets
from datetime import timedelta
from typing import Any

from bson import ObjectId

from app.db import mongo
from app.models.common import MatchStatus, now
from app.services.fixtures import generate_fixtures
from app.services.scoring import DEFAULT_PROFILE


def assign_pids(participants: list[dict]) -> list[dict]:
    for index, participant in enumerate(participants, start=1):
        participant.setdefault("pid", secrets.token_hex(4))
        if participant.get("seed") is None:
            participant["seed"] = index
    return participants


def points_config(tournament: dict, profile: dict) -> dict[str, int]:
    config = tournament.get("config", {})
    return {
        "win": config.get("points_win") if config.get("points_win") is not None else profile["points_win"],
        "draw": config.get("points_draw") if config.get("points_draw") is not None else profile["points_draw"],
        "loss": config.get("points_loss") if config.get("points_loss") is not None else profile["points_loss"],
    }


async def sport_profile(sport_key: str) -> dict:
    sport = await mongo.sports().find_one({"key": sport_key})
    return {**DEFAULT_PROFILE, **((sport or {}).get("scoring") or {})}


def schedule_plans(plans: list[dict], tournament: dict) -> None:
    """Spread matches over the available courts, starting at the tournament time."""
    config = tournament.get("config", {})
    start = tournament.get("starts_at")
    if not start:
        return
    courts = max(1, int(config.get("courts", 1)))
    minutes = max(5, int(config.get("match_minutes", 30)))
    ordered = sorted(plans, key=lambda p: (p["round"], p["slot"]))
    for index, plan in enumerate(ordered):
        wave, court = divmod(index, courts)
        plan["scheduled_at"] = start + timedelta(minutes=minutes * wave)
        plan["court"] = f"Court {court + 1}" if courts > 1 else None


async def store_plans(tournament: dict, plans: list[dict]) -> int:
    """Insert generated plans, converting local refs into real match ids."""
    if not plans:
        return 0

    ids = {plan["ref"]: ObjectId() for plan in plans}
    documents: list[dict[str, Any]] = []

    for plan in plans:
        document = dict(plan)
        ref = document.pop("ref")
        next_ref = document.pop("next_ref", None)
        loser_next_ref = document.pop("loser_next_ref", None)
        document["_id"] = ids[ref]
        document["tournament_id"] = tournament["_id"]
        document["next_match_id"] = ids.get(next_ref) if next_ref else None
        document["loser_next_match_id"] = ids.get(loser_next_ref) if loser_next_ref else None
        document["created_at"] = now()
        document["updated_at"] = now()
        documents.append(document)

    await mongo.matches().insert_many(documents)

    # a bye can leave a later match fully seated already
    await mongo.matches().update_many(
        {
            "tournament_id": tournament["_id"],
            "status": MatchStatus.pending.value,
            "home.participant_id": {"$ne": None},
            "away.participant_id": {"$ne": None},
        },
        {"$set": {"status": MatchStatus.scheduled.value}},
    )
    return len(documents)


async def build_fixtures(tournament: dict) -> int:
    participants = assign_pids(list(tournament.get("participants", [])))
    plans = generate_fixtures(tournament["format"], participants, tournament.get("config", {}))
    schedule_plans(plans, tournament)
    return await store_plans(tournament, plans)


async def clear_fixtures(tournament_id: ObjectId) -> int:
    result = await mongo.matches().delete_many({"tournament_id": tournament_id})
    return result.deleted_count


async def participant_index(tournament: dict) -> dict[str, dict]:
    return {p["pid"]: p for p in tournament.get("participants", []) if p.get("pid")}
