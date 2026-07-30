#!/usr/bin/env python
"""Fill Bracketeer with a believable demo season.

    python scripts/create_db.py --drop --with-admin
    python scripts/seed_demo.py

Creates players, teams and four tournaments across four sports, then plays out
the fixtures so tables, brackets and results all have something to show.
"""
from __future__ import annotations

import asyncio
import random
import sys
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from bson import ObjectId  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db import mongo  # noqa: E402
from app.models.common import MatchStatus, TournamentStatus, now, slugify  # noqa: E402
from app.services import progression, standings as standings_service, tournaments as service  # noqa: E402
from app.services.scoring import resolve_result  # noqa: E402

random.seed(17)

PLAYERS = [
    ("Aarav Menon", "aarav@bracketeer.app"), ("Priya Raghavan", "priya@bracketeer.app"),
    ("Diego Alvarez", "diego@bracketeer.app"), ("Mei Chen", "mei@bracketeer.app"),
    ("Tobias Fischer", "tobias@bracketeer.app"), ("Nadia Haddad", "nadia@bracketeer.app"),
    ("Sam Okafor", "sam@bracketeer.app"), ("Lucia Rossi", "lucia@bracketeer.app"),
    ("Ravi Shankar", "ravi@bracketeer.app"), ("Hannah Weber", "hannah@bracketeer.app"),
    ("Kenji Watanabe", "kenji@bracketeer.app"), ("Zoe Mitchell", "zoe@bracketeer.app"),
]

FOOSBALL_TEAMS = ["Table Titans", "Rod Warriors", "Spin Doctors", "Bar Benders", "Goal Diggers", "Tilt Kings"]
CRICKET_TEAMS = ["Backend Bashers", "Frontend Flyers", "Data Dragons", "Cloud Cutters",
                 "Sales Slammers", "Design Drivers", "Ops Owls", "Support Strikers"]
BADMINTON_ENTRIES = ["Aarav Menon", "Priya Raghavan", "Mei Chen", "Tobias Fischer",
                     "Nadia Haddad", "Sam Okafor", "Kenji Watanabe", "Zoe Mitchell"]
TABLE_TENNIS_ENTRIES = ["Diego Alvarez", "Lucia Rossi", "Ravi Shankar", "Hannah Weber",
                        "Sam Okafor", "Mei Chen"]
PALETTE = ["#2A3AE0", "#0FA3A3", "#E2444A", "#F2A03D", "#7A4BE0", "#1F9254", "#C2185B", "#00796B"]


async def upsert_user(name: str, email: str, role: str = "player") -> ObjectId:
    document = {
        "name": name, "email": email, "handle": email.split("@")[0], "role": role,
        "password_hash": hash_password("bracketeer123"),
        "avatar_color": PALETTE[sum(map(ord, email)) % len(PALETTE)],
    }
    await mongo.users().update_one(
        {"email": email}, {"$set": document, "$setOnInsert": {"created_at": now()}}, upsert=True
    )
    found = await mongo.users().find_one({"email": email})
    return found["_id"]


async def upsert_team(name: str, sport_key: str, members: list[str], color: str) -> dict:
    document = {
        "name": name, "slug": slugify(f"{name}-{sport_key}"), "sport_key": sport_key,
        "captain_id": members[0] if members else None, "member_ids": members,
        "color": color, "home_venue": None, "created_by": None,
    }
    await mongo.teams().update_one(
        {"slug": document["slug"]}, {"$set": document, "$setOnInsert": {"created_at": now()}}, upsert=True
    )
    return await mongo.teams().find_one({"slug": document["slug"]})


async def create_tournament(**fields) -> dict:
    document = {
        "status": TournamentStatus.draft.value,
        "created_at": now(), "updated_at": now(), "created_by": None,
        **fields,
    }
    document["slug"] = slugify(document["name"])
    document["participants"] = service.assign_pids(document["participants"])
    await mongo.tournaments().delete_many({"slug": document["slug"]})
    result = await mongo.tournaments().insert_one(document)
    document["_id"] = result.inserted_id
    return document


def invent_score(profile: dict) -> dict:
    """A plausible scoreline for the sport's scoring profile."""
    if profile["mode"] == "sets":
        target = profile.get("target_score") or 21
        needed = profile.get("sets_to_win") or 2
        sets, home_wins, away_wins = [], 0, 0
        while home_wins < needed and away_wins < needed:
            if random.random() < 0.5:
                sets.append({"home": target, "away": random.randint(max(0, target - 9), target - 2)})
                home_wins += 1
            else:
                sets.append({"home": random.randint(max(0, target - 9), target - 2), "away": target})
                away_wins += 1
        return {"sets": sets, "status": MatchStatus.completed.value, "detail": {}}

    unit = profile.get("unit")
    if unit == "runs":
        home, away = random.randint(90, 210), random.randint(90, 210)
    elif unit == "goals":
        home, away = random.randint(0, 10), random.randint(0, 10)
    else:
        home, away = random.randint(0, 25), random.randint(0, 25)
    if home == away and not profile.get("allow_draw"):
        home += random.choice([1, 2])
    return {"home_score": home, "away_score": away, "sets": [], "status": MatchStatus.completed.value, "detail": {}}


async def play(tournament: dict, profile: dict, limit_round: int | None = None, stages: set[str] | None = None) -> int:
    """Score every playable match, following the bracket as it opens up."""
    played = 0
    for _ in range(40):  # each pass can unlock the next round
        query = {
            "tournament_id": tournament["_id"],
            "status": {"$in": [MatchStatus.scheduled.value, MatchStatus.live.value]},
            "home.participant_id": {"$ne": None},
            "away.participant_id": {"$ne": None},
        }
        if limit_round:
            query["round"] = {"$lte": limit_round}
        if stages:
            query["stage"] = {"$in": list(stages)}
        pending = await mongo.matches().find(query).sort([("round", 1), ("slot", 1)]).to_list(500)
        if not pending:
            break
        for match in pending:
            result = resolve_result(
                invent_score(profile),
                match["home"]["participant_id"],
                match["away"]["participant_id"],
                profile,
            )
            result["completed_at"] = now()
            result["updated_at"] = now()
            updated = await mongo.matches().find_one_and_update(
                {"_id": match["_id"]}, {"$set": result}, return_document=True
            )
            await progression.advance(mongo.matches(), updated)
            played += 1
    return played


async def seed() -> None:
    print(f"seeding {settings.mongodb_db} at {settings.mongodb_uri}")
    await mongo.tournaments().delete_many({})
    await mongo.matches().delete_many({})

    await upsert_user("Bracketeer Admin", "admin@bracketeer.app", "admin")
    organizer = await upsert_user("Maya Iyer", "maya@bracketeer.app", "organizer")
    player_ids: dict[str, str] = {}
    for name, email in PLAYERS:
        player_ids[name] = str(await upsert_user(name, email))
    print(f"players: {len(player_ids) + 2}")

    ids = list(player_ids.values())
    foosball_teams = []
    for index, name in enumerate(FOOSBALL_TEAMS):
        members = [ids[(index * 2) % len(ids)], ids[(index * 2 + 1) % len(ids)]]
        foosball_teams.append(await upsert_team(name, "foosball", members, PALETTE[index % len(PALETTE)]))
    cricket_teams = []
    for index, name in enumerate(CRICKET_TEAMS):
        members = [ids[(index + offset) % len(ids)] for offset in range(4)]
        cricket_teams.append(await upsert_team(name, "cricket", members, PALETTE[index % len(PALETTE)]))
    print(f"teams: {len(foosball_teams) + len(cricket_teams)}")

    start = now().replace(minute=0, second=0, microsecond=0) + timedelta(days=1)

    # 1. foosball league, played to the last whistle
    foosball = await create_tournament(
        name="Friday Night Foosball", sport_key="foosball", format="round_robin",
        participant_type="team", venue="Break room table",
        description="Six pairs, home and away, bragging rights until Monday.",
        starts_at=start, created_by=str(organizer),
        config={"legs": 2, "groups_count": 2, "advance_per_group": 2, "knockout_format": "single_elimination",
                "swiss_rounds": 5, "third_place_match": False, "best_of": 1, "seeding": "as_entered",
                "points_win": None, "points_draw": None, "points_loss": None, "courts": 2, "match_minutes": 15},
        participants=[{"ref_id": str(t["_id"]), "type": "team", "name": t["name"], "seed": i + 1,
                       "color": t.get("color")} for i, t in enumerate(foosball_teams)],
    )
    await service.build_fixtures(foosball)
    await mongo.tournaments().update_one({"_id": foosball["_id"]}, {"$set": {"participants": foosball["participants"], "status": TournamentStatus.in_progress.value}})
    profile = await service.sport_profile("foosball")
    print(f"Friday Night Foosball: {await play(foosball, profile)} matches played")
    await mongo.tournaments().update_one({"_id": foosball["_id"]}, {"$set": {"status": TournamentStatus.completed.value}})

    # 2. badminton knockout, semi-finals still to come
    badminton = await create_tournament(
        name="Summer Smash Singles", sport_key="badminton", format="single_elimination",
        participant_type="player", venue="Court 1 & 2",
        description="Eight singles players, best of three games, third place decided.",
        starts_at=start + timedelta(days=3), created_by=str(organizer),
        config={"legs": 1, "groups_count": 2, "advance_per_group": 2, "knockout_format": "single_elimination",
                "swiss_rounds": 5, "third_place_match": True, "best_of": 3, "seeding": "seeded",
                "points_win": None, "points_draw": None, "points_loss": None, "courts": 2, "match_minutes": 25},
        participants=[{"ref_id": player_ids[name], "type": "player", "name": name, "seed": i + 1, "color": None}
                      for i, name in enumerate(BADMINTON_ENTRIES)],
    )
    await service.build_fixtures(badminton)
    await mongo.tournaments().update_one({"_id": badminton["_id"]}, {"$set": {"participants": badminton["participants"], "status": TournamentStatus.in_progress.value}})
    profile = await service.sport_profile("badminton")
    print(f"Summer Smash Singles: {await play(badminton, profile, limit_round=1)} matches played")

    # 3. cricket groups into knockout, group stage complete
    cricket = await create_tournament(
        name="Office Premier League", sport_key="cricket", format="groups_knockout",
        participant_type="team", venue="Turf ground",
        description="Two groups of four, top two qualify, ten overs a side.",
        starts_at=start + timedelta(days=7), created_by=str(organizer),
        config={"legs": 1, "groups_count": 2, "advance_per_group": 2, "knockout_format": "single_elimination",
                "swiss_rounds": 5, "third_place_match": True, "best_of": 1, "seeding": "seeded",
                "points_win": None, "points_draw": None, "points_loss": None, "courts": 1, "match_minutes": 90},
        participants=[{"ref_id": str(t["_id"]), "type": "team", "name": t["name"], "seed": i + 1,
                       "color": t.get("color")} for i, t in enumerate(cricket_teams)],
    )
    await service.build_fixtures(cricket)
    await mongo.tournaments().update_one({"_id": cricket["_id"]}, {"$set": {"participants": cricket["participants"], "status": TournamentStatus.in_progress.value}})
    profile = await service.sport_profile("cricket")
    print(f"Office Premier League: {await play(cricket, profile, stages={'group'})} group matches played")

    documents = await mongo.matches().find({"tournament_id": cricket["_id"]}).to_list(500)
    table = standings_service.compute(
        cricket["participants"], documents,
        points=service.points_config(cricket, profile), tiebreakers=profile.get("tiebreakers"), grouped=True,
    )
    index = {p["pid"]: p for p in cricket["participants"]}
    mapping = {source: index[pid] for source, pid in standings_service.qualifiers(table, 2).items()}
    await progression.seat_participants(mongo.matches(), cricket["_id"], mapping)
    print(f"Office Premier League: {len(mapping)} teams promoted to the semi-finals")

    # 4. table tennis swiss, round one in the books
    swiss_cup = await create_tournament(
        name="Paddle Swiss Open", sport_key="table_tennis", format="swiss",
        participant_type="player", venue="Rec room",
        description="Five Swiss rounds, no eliminations, pair by score each round.",
        starts_at=start + timedelta(days=10), created_by=str(organizer),
        config={"legs": 1, "groups_count": 2, "advance_per_group": 2, "knockout_format": "single_elimination",
                "swiss_rounds": 5, "third_place_match": False, "best_of": 5, "seeding": "random",
                "points_win": None, "points_draw": None, "points_loss": None, "courts": 2, "match_minutes": 20},
        participants=[{"ref_id": player_ids[name], "type": "player", "name": name, "seed": i + 1, "color": None}
                      for i, name in enumerate(TABLE_TENNIS_ENTRIES)],
    )
    await service.build_fixtures(swiss_cup)
    await mongo.tournaments().update_one({"_id": swiss_cup["_id"]}, {"$set": {"participants": swiss_cup["participants"], "status": TournamentStatus.in_progress.value}})
    profile = await service.sport_profile("table_tennis")
    print(f"Paddle Swiss Open: {await play(swiss_cup, profile, limit_round=1)} matches played")

    print("\nSign in with admin@bracketeer.app / bracketeer123")
    await mongo.close_client()


if __name__ == "__main__":
    asyncio.run(seed())
