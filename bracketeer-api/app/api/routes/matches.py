from bson import ObjectId
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import Field

from app.api.routes.ws import ws_manager
from app.core.deps import Organizer, ensure_owner_or_admin
from app.db import mongo
from app.models.common import (
    ApiModel,
    MatchStatus,
    Stage,
    TournamentFormat,
    TournamentStatus,
    now,
    serialize,
    to_object_id,
)
from app.models.match import MatchOut, MatchSchedule, ScoreSubmit
from app.services import progression, tournaments as service
from app.services.scoring import ScoringError, resolve_result

router = APIRouter(prefix="/matches", tags=["matches"])

OPEN_STATUSES = {MatchStatus.pending.value, MatchStatus.scheduled.value, MatchStatus.live.value}


class ManualMatch(ApiModel):
    tournament_id: str
    home_participant_id: str
    away_participant_id: str
    round: int = Field(default=1, ge=1)
    round_name: str = "Challenge"
    stage: Stage = Stage.league
    court: str | None = None


async def load(match_id: str) -> dict:
    document = await mongo.matches().find_one({"_id": to_object_id(match_id, "match id")})
    if not document:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No match with that id")
    return document


async def refresh_tournament_status(tournament_id: ObjectId) -> None:
    tournament = await mongo.tournaments().find_one({"_id": tournament_id})
    if not tournament:
        return
    total_count = await mongo.matches().count_documents({"tournament_id": tournament_id})
    if total_count == 0:
        if tournament["format"] != TournamentFormat.ladder.value and tournament["status"] != TournamentStatus.draft.value:
            await mongo.tournaments().update_one(
                {"_id": tournament_id}, {"$set": {"status": TournamentStatus.draft.value, "updated_at": now()}}
            )
        return

    open_count = await mongo.matches().count_documents(
        {"tournament_id": tournament_id, "status": {"$in": list(OPEN_STATUSES)}}
    )
    played_rounds = 0
    if tournament["format"] == TournamentFormat.swiss.value:
        last = await mongo.matches().find({"tournament_id": tournament_id}).sort("round", -1).to_list(1)
        played_rounds = last[0]["round"] if last else 0

    finished = open_count == 0
    if tournament["format"] == TournamentFormat.swiss.value:
        finished = finished and played_rounds >= tournament["config"].get("swiss_rounds", 5)
    if tournament["format"] == TournamentFormat.ladder.value:
        finished = False

    new_status = TournamentStatus.completed.value if finished else TournamentStatus.in_progress.value
    if tournament["status"] != new_status:
        await mongo.tournaments().update_one(
            {"_id": tournament_id}, {"$set": {"status": new_status, "updated_at": now()}}
        )


@router.get("", response_model=list[MatchOut])
async def list_matches(
    tournament: str | None = Query(default=None, description="Tournament id"),
    participant: str | None = Query(default=None),
    match_status: str | None = Query(default=None, alias="status"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=200, le=1000),
) -> list[MatchOut]:
    query: dict = {}
    if tournament:
        query["tournament_id"] = to_object_id(tournament, "tournament id")
    if match_status:
        query["status"] = match_status
    if participant:
        query["$or"] = [
            {"home.participant_id": participant},
            {"away.participant_id": participant},
        ]
    documents = (
        await mongo.matches()
        .find(query)
        .sort([("scheduled_at", 1), ("round", 1), ("slot", 1)])
        .skip(skip)
        .to_list(limit)
    )
    return [MatchOut(**serialize(d)) for d in documents]


@router.get("/{match_id}", response_model=MatchOut)
async def get_match(match_id: str) -> MatchOut:
    return MatchOut(**serialize(await load(match_id)))


@router.post("/{match_id}/score", response_model=MatchOut)
async def submit_score(match_id: str, payload: ScoreSubmit, actor: Organizer) -> MatchOut:
    match = await load(match_id)
    tournament = await mongo.tournaments().find_one({"_id": match["tournament_id"]})
    if not tournament:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No tournament for this match")
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to score matches in this tournament",
    )

    home_id = (match.get("home") or {}).get("participant_id")
    away_id = (match.get("away") or {}).get("participant_id")
    if not home_id or not away_id:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Both sides need to be decided before a score can go in"
        )

    profile = await service.sport_profile(tournament["sport_key"])

    try:
        result = resolve_result(payload.model_dump(), home_id, away_id, profile, stage=match.get("stage"))
    except ScoringError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    try:
        await progression.ensure_reopenable(mongo.matches(), match, result)
    except progression.ProgressionConflictError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc

    result["updated_at"] = now()
    result["completed_at"] = now() if result["status"] in {
        MatchStatus.completed.value, MatchStatus.walkover.value
    } else None

    updated = await mongo.matches().find_one_and_update(
        {"_id": match["_id"]}, {"$set": result}, return_document=True
    )
    touched_ids = await progression.sync_downstream(mongo.matches(), updated)
    await refresh_tournament_status(match["tournament_id"])

    # Broadcast real-time update over WebSocket
    out_serialized = serialize(updated)
    await ws_manager.broadcast(
        str(match["tournament_id"]),
        {"event": "match_updated", "match": out_serialized},
    )
    for touched_id in touched_ids:
        touched_doc = await mongo.matches().find_one({"_id": touched_id})
        if touched_doc:
            await ws_manager.broadcast(
                str(match["tournament_id"]),
                {"event": "match_updated", "match": serialize(touched_doc)},
            )

    return MatchOut(**out_serialized)


@router.patch("/{match_id}", response_model=MatchOut)
async def reschedule(match_id: str, payload: MatchSchedule, actor: Organizer) -> MatchOut:
    existing = await load(match_id)
    tournament = await mongo.tournaments().find_one({"_id": existing["tournament_id"]})
    if tournament:
        ensure_owner_or_admin(
            tournament.get("created_by"),
            actor,
            "You do not have permission to edit matches in this tournament",
        )
    changes = payload.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nothing to update")
    changes["updated_at"] = now()
    document = await mongo.matches().find_one_and_update(
        {"_id": existing["_id"]}, {"$set": changes}, return_document=True
    )

    out_serialized = serialize(document)
    await ws_manager.broadcast(
        str(document["tournament_id"]),
        {"event": "match_updated", "match": out_serialized},
    )
    return MatchOut(**out_serialized)


@router.post("", response_model=MatchOut, status_code=status.HTTP_201_CREATED)
async def create_match(payload: ManualMatch, actor: Organizer) -> MatchOut:
    """Add a one-off fixture: ladder challenges, friendlies, replays."""
    tournament = await mongo.tournaments().find_one({"_id": to_object_id(payload.tournament_id, "tournament id")})
    if not tournament:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No tournament with that id")
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to add matches to this tournament",
    )
    if payload.home_participant_id == payload.away_participant_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Choose two different participants")

    index = {p["pid"]: p for p in tournament.get("participants", [])}
    for pid in (payload.home_participant_id, payload.away_participant_id):
        if pid not in index:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, f"{pid} is not entered in this tournament")

    slot = await mongo.matches().count_documents(
        {"tournament_id": tournament["_id"], "round": payload.round}
    ) + 1
    document = {
        "tournament_id": tournament["_id"],
        "stage": payload.stage.value,
        "group": None,
        "round": payload.round,
        "round_name": payload.round_name,
        "slot": slot,
        "home": {"participant_id": payload.home_participant_id,
                 "name": index[payload.home_participant_id]["name"], "source": None, "seed": None},
        "away": {"participant_id": payload.away_participant_id,
                 "name": index[payload.away_participant_id]["name"], "source": None, "seed": None},
        "status": MatchStatus.scheduled.value,
        "home_score": None, "away_score": None, "sets": [], "winner_id": None, "loser_id": None,
        "is_draw": False, "detail": {}, "court": payload.court, "scheduled_at": None,
        "completed_at": None, "next_match_id": None, "next_slot": None,
        "loser_next_match_id": None, "loser_next_slot": None,
        "created_at": now(), "updated_at": now(),
    }
    result = await mongo.matches().insert_one(document)
    document["_id"] = result.inserted_id
    await refresh_tournament_status(tournament["_id"])

    out_serialized = serialize(document)
    await ws_manager.broadcast(
        str(tournament["_id"]),
        {"event": "match_created", "match": out_serialized},
    )
    return MatchOut(**out_serialized)


@router.delete("/{match_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_match(match_id: str, actor: Organizer) -> None:
    match = await mongo.matches().find_one({"_id": to_object_id(match_id, "match id")})
    if not match:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No match with that id")
    tournament = await mongo.tournaments().find_one({"_id": match["tournament_id"]})
    if tournament:
        ensure_owner_or_admin(
            tournament.get("created_by"),
            actor,
            "You do not have permission to delete matches in this tournament",
        )
    await mongo.matches().delete_one({"_id": match["_id"]})
    await refresh_tournament_status(match["tournament_id"])
    await ws_manager.broadcast(
        str(match["tournament_id"]),
        {"event": "match_deleted", "match_id": match_id},
    )
