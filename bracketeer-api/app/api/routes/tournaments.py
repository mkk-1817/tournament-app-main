import re
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, HTTPException, Query, status

from app.api.routes.ws import ws_manager
from app.core.deps import Organizer, ensure_owner_or_admin
from app.db import mongo
from app.models.common import (
    MatchStatus,
    Stage,
    TournamentFormat,
    TournamentStatus,
    now,
    serialize,
    slugify,
    to_object_id,
)
from app.models.match import MatchOut
from app.models.tournament import (
    ParticipantsUpdate,
    StandingRow,
    TournamentCreate,
    TournamentOut,
    TournamentUpdate,
)
from app.services import progression, standings as standings_service, tournaments as service
from app.services.formats import swiss

router = APIRouter(prefix="/tournaments", tags=["tournaments"])


async def load(tournament_id: str) -> dict:
    query: dict[str, Any] = {"slug": tournament_id}
    if ObjectId.is_valid(tournament_id):
        query = {"_id": ObjectId(tournament_id)}
    document = await mongo.tournaments().find_one(query)
    if not document:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No tournament with that id")
    return document


async def unique_slug(name: str) -> str:
    base = slugify(name)
    slug, suffix = base, 2
    while await mongo.tournaments().find_one({"slug": slug}):
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


def guard_locked(tournament: dict) -> None:
    if tournament["status"] in {TournamentStatus.in_progress.value, TournamentStatus.completed.value}:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Results are already in. Reset the fixtures before changing the line-up.",
        )


@router.get("", response_model=list[TournamentOut])
async def list_tournaments(
    sport: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, le=200),
) -> list[TournamentOut]:
    query: dict = {}
    if sport:
        query["sport_key"] = sport
    if status_filter:
        query["status"] = status_filter
    if q:
        query["name"] = {"$regex": re.escape(q), "$options": "i"}
    documents = await mongo.tournaments().find(query).sort("created_at", -1).skip(skip).to_list(limit)
    return [TournamentOut(**serialize(d)) for d in documents]


@router.post("", response_model=TournamentOut, status_code=status.HTTP_201_CREATED)
async def create_tournament(payload: TournamentCreate, user: Organizer) -> TournamentOut:
    sport = await mongo.sports().find_one({"key": payload.sport_key})
    if not sport:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"No sport called {payload.sport_key}")

    document = payload.model_dump()
    if document.get("config", {}).get("team_size") is None:
        document["config"]["team_size"] = sport.get("team_size", 1)

    document["participants"] = service.assign_pids(document.get("participants", []))
    document["slug"] = await unique_slug(payload.name)
    document["status"] = TournamentStatus.draft.value
    document["created_by"] = str(user["_id"])
    document["created_at"] = now()
    document["updated_at"] = now()
    result = await mongo.tournaments().insert_one(document)
    document["_id"] = result.inserted_id
    return TournamentOut(**serialize(document))


@router.get("/{tournament_id}", response_model=TournamentOut)
async def get_tournament(tournament_id: str) -> TournamentOut:
    return TournamentOut(**serialize(await load(tournament_id)))


@router.patch("/{tournament_id}", response_model=TournamentOut)
async def update_tournament(tournament_id: str, payload: TournamentUpdate, actor: Organizer) -> TournamentOut:
    tournament = await load(tournament_id)
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to edit this tournament",
    )
    changes = payload.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nothing to update")
    changes["updated_at"] = now()
    updated = await mongo.tournaments().find_one_and_update(
        {"_id": tournament["_id"]}, {"$set": changes}, return_document=True
    )
    return TournamentOut(**serialize(updated))


@router.put("/{tournament_id}/participants", response_model=TournamentOut)
async def set_participants(tournament_id: str, payload: ParticipantsUpdate, actor: Organizer) -> TournamentOut:
    tournament = await load(tournament_id)
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to edit this tournament",
    )
    guard_locked(tournament)
    existing = {p["name"].strip().lower(): p.get("pid") for p in tournament.get("participants", [])}
    participants = []
    for entry in payload.participants:
        data = entry.model_dump()
        data["pid"] = existing.get(data["name"].strip().lower())
        participants.append(data)
    service.assign_pids(participants)

    updated = await mongo.tournaments().find_one_and_update(
        {"_id": tournament["_id"]},
        {"$set": {"participants": participants, "updated_at": now()}},
        return_document=True,
    )
    return TournamentOut(**serialize(updated))


@router.post("/{tournament_id}/fixtures", response_model=list[MatchOut], status_code=status.HTTP_201_CREATED)
async def generate_fixtures(tournament_id: str, actor: Organizer) -> list[MatchOut]:
    tournament = await load(tournament_id)
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to draw fixtures for this tournament",
    )
    if await mongo.matches().count_documents({"tournament_id": tournament["_id"]}):
        raise HTTPException(status.HTTP_409_CONFLICT, "Fixtures already exist. Reset them first.")
    if len(tournament.get("participants", [])) < 2:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Add at least two participants first")

    created = await service.build_fixtures(tournament)
    if not created and tournament["format"] != TournamentFormat.ladder.value:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That line-up produced no fixtures")

    await mongo.tournaments().update_one(
        {"_id": tournament["_id"]},
        {"$set": {
            "participants": tournament["participants"],
            "status": TournamentStatus.in_progress.value,
            "updated_at": now(),
        }},
    )
    await ws_manager.broadcast(str(tournament["_id"]), {"event": "fixtures_updated"})
    return await list_matches(tournament_id)


@router.delete("/{tournament_id}/fixtures", status_code=status.HTTP_204_NO_CONTENT)
async def reset_fixtures(tournament_id: str, actor: Organizer) -> None:
    tournament = await load(tournament_id)
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to reset fixtures for this tournament",
    )
    await service.clear_fixtures(tournament["_id"])
    await mongo.tournaments().update_one(
        {"_id": tournament["_id"]},
        {"$set": {"status": TournamentStatus.draft.value, "updated_at": now()}},
    )
    await ws_manager.broadcast(str(tournament["_id"]), {"event": "fixtures_updated"})


@router.get("/{tournament_id}/matches", response_model=list[MatchOut])
async def list_matches(
    tournament_id: str,
    stage: str | None = Query(default=None),
    match_status: str | None = Query(default=None, alias="status"),
) -> list[MatchOut]:
    tournament = await load(tournament_id)
    query: dict = {"tournament_id": tournament["_id"]}
    if stage:
        query["stage"] = stage
    if match_status:
        query["status"] = match_status
    documents = (
        await mongo.matches()
        .find(query)
        .sort([("round", 1), ("group", 1), ("slot", 1)])
        .to_list(2000)
    )
    return [MatchOut(**serialize(d)) for d in documents]


@router.get("/{tournament_id}/standings", response_model=list[StandingRow])
async def get_standings(tournament_id: str) -> list[StandingRow]:
    tournament = await load(tournament_id)
    profile = await service.sport_profile(tournament["sport_key"])
    documents = await mongo.matches().find({"tournament_id": tournament["_id"]}).to_list(2000)
    table = standings_service.compute(
        participants=tournament.get("participants", []),
        matches=documents,
        points=service.points_config(tournament, profile),
        tiebreakers=profile.get("tiebreakers"),
        grouped=tournament["format"] == TournamentFormat.groups_knockout.value,
    )
    return [StandingRow(**row) for row in table]


@router.post("/{tournament_id}/rounds", response_model=list[MatchOut], status_code=status.HTTP_201_CREATED)
async def next_swiss_round(tournament_id: str, actor: Organizer) -> list[MatchOut]:
    """Pair the next Swiss round from the current table."""
    tournament = await load(tournament_id)
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to pair rounds for this tournament",
    )
    if tournament["format"] != TournamentFormat.swiss.value:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Only Swiss tournaments pair round by round")

    documents = await mongo.matches().find({"tournament_id": tournament["_id"]}).to_list(2000)
    played_rounds = max((m["round"] for m in documents), default=0)
    open_matches = [m for m in documents if m["status"] in {MatchStatus.scheduled.value, MatchStatus.pending.value, MatchStatus.live.value}]
    if open_matches:
        raise HTTPException(status.HTTP_409_CONFLICT, "Finish the current round before pairing the next one")
    if played_rounds >= tournament["config"].get("swiss_rounds", 5):
        raise HTTPException(status.HTTP_409_CONFLICT, "Every scheduled Swiss round has been played")

    profile = await service.sport_profile(tournament["sport_key"])
    table = standings_service.compute(
        tournament["participants"], documents,
        points=service.points_config(tournament, profile),
        tiebreakers=profile.get("tiebreakers"),
    )
    played_pairs = set()
    byes = set()
    for match in documents:
        home = (match.get("home") or {}).get("participant_id")
        away = (match.get("away") or {}).get("participant_id")
        if match["status"] == MatchStatus.bye.value and home:
            byes.add(home)
        if home and away:
            played_pairs.add((home, away) if home < away else (away, home))

    plans = swiss.generate_round(
        tournament["participants"],
        round_no=played_rounds + 1,
        played=played_pairs,
        byes=byes,
        ranked=[row["participant_id"] for row in table],
    )
    service.schedule_plans(plans, tournament)
    await service.store_plans(tournament, plans)
    await ws_manager.broadcast(str(tournament["_id"]), {"event": "fixtures_updated"})
    return await list_matches(tournament_id)


@router.post("/{tournament_id}/promote", response_model=list[MatchOut])
async def promote_group_winners(tournament_id: str, actor: Organizer) -> list[MatchOut]:
    """Seat the group qualifiers into the knockout bracket."""
    tournament = await load(tournament_id)
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to promote qualifiers for this tournament",
    )
    if tournament["format"] != TournamentFormat.groups_knockout.value:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This tournament has no group stage")

    documents = await mongo.matches().find({"tournament_id": tournament["_id"]}).to_list(2000)
    unfinished = [
        m for m in documents
        if m["stage"] == Stage.group.value
        and m["status"] not in {MatchStatus.completed.value, MatchStatus.walkover.value, MatchStatus.bye.value}
    ]
    if unfinished:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"{len(unfinished)} group matches still need a result",
        )

    profile = await service.sport_profile(tournament["sport_key"])
    table = standings_service.compute(
        tournament["participants"], documents,
        points=service.points_config(tournament, profile),
        tiebreakers=profile.get("tiebreakers"),
        grouped=True,
    )
    group_sizes: dict[str, int] = {}
    for row in table:
        if row.get("group"):
            group_sizes[row["group"]] = group_sizes.get(row["group"], 0) + 1
    advance = min(
        tournament["config"].get("advance_per_group", 2),
        min(group_sizes.values(), default=0),
    )
    sources = standings_service.qualifiers(table, advance)
    index = {p["pid"]: p for p in tournament["participants"]}
    mapping = {source: index[pid] for source, pid in sources.items() if pid in index}
    await progression.seat_participants(mongo.matches(), tournament["_id"], mapping)
    await ws_manager.broadcast(str(tournament["_id"]), {"event": "fixtures_updated"})
    return await list_matches(tournament_id)


@router.delete("/{tournament_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tournament(tournament_id: str, actor: Organizer) -> None:
    tournament = await load(tournament_id)
    ensure_owner_or_admin(
        tournament.get("created_by"),
        actor,
        "You do not have permission to delete this tournament",
    )
    await mongo.matches().delete_many({"tournament_id": tournament["_id"]})
    await mongo.tournaments().delete_one({"_id": tournament["_id"]})
