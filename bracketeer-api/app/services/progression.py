"""Move winners and losers along the bracket once a match is decided."""
from __future__ import annotations

from typing import Any

from bson import ObjectId

from app.models.common import MatchStatus


def side_payload(match: dict, participant_id: str) -> dict:
    for key in ("home", "away"):
        entry = match.get(key) or {}
        if entry.get("participant_id") == participant_id:
            return {"participant_id": participant_id, "name": entry.get("name"), "source": None,
                    "seed": entry.get("seed")}
    return {"participant_id": participant_id, "name": None, "source": None, "seed": None}


async def advance(collection: Any, match: dict) -> list[ObjectId]:
    """Write the result of ``match`` into the matches it feeds. Returns touched ids."""
    touched: list[ObjectId] = []
    moves = [
        (match.get("next_match_id"), match.get("next_slot"), match.get("winner_id")),
        (match.get("loser_next_match_id"), match.get("loser_next_slot"), match.get("loser_id")),
    ]

    for target_id, slot, participant_id in moves:
        if not target_id or not slot or not participant_id:
            continue
        target = await collection.find_one({"_id": ObjectId(target_id)})
        if not target or target.get("status") in {MatchStatus.completed.value, MatchStatus.walkover.value}:
            continue

        update = {slot: side_payload(match, participant_id)}
        other = "away" if slot == "home" else "home"
        other_ready = bool((target.get(other) or {}).get("participant_id"))
        if other_ready and target.get("status") == MatchStatus.pending.value:
            update["status"] = MatchStatus.scheduled.value

        await collection.update_one({"_id": target["_id"]}, {"$set": update})
        touched.append(target["_id"])

    return touched


async def seat_participants(collection: Any, tournament_id: ObjectId, mapping: dict[str, dict]) -> int:
    """Replace placeholder sources (e.g. "Group A #1") with real participants."""
    updated = 0
    for source, participant in mapping.items():
        for slot in ("home", "away"):
            cursor = collection.find(
                {"tournament_id": tournament_id, f"{slot}.source": source, f"{slot}.participant_id": None}
            )
            async for match in cursor:
                await collection.update_one(
                    {"_id": match["_id"]},
                    {"$set": {slot: {"participant_id": participant["pid"], "name": participant["name"],
                                     "source": source, "seed": participant.get("seed")}}},
                )
                updated += 1

    cursor = collection.find({"tournament_id": tournament_id, "status": MatchStatus.pending.value})
    async for match in cursor:
        if (match.get("home") or {}).get("participant_id") and (match.get("away") or {}).get("participant_id"):
            await collection.update_one(
                {"_id": match["_id"]}, {"$set": {"status": MatchStatus.scheduled.value}}
            )
    return updated
