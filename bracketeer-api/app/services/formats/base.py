"""Building blocks shared by every fixture generator.

A generator turns a list of participants into a list of *match plans*: plain
dicts that the tournament service persists. Plans reference each other by a
local ``ref`` string; the service swaps those for real ObjectIds after insert.
"""
from __future__ import annotations

import math
import random
from typing import Any, Iterable

from app.models.common import MatchStatus, Stage

Plan = dict[str, Any]
Participant = dict[str, Any]  # {"pid": str, "name": str, "seed": int | None}


def match_plan(
    ref: str,
    stage: Stage,
    round_no: int,
    round_name: str,
    slot: int,
    home: dict | None = None,
    away: dict | None = None,
    group: str | None = None,
    status: MatchStatus = MatchStatus.scheduled,
) -> Plan:
    return {
        "ref": ref,
        "stage": stage.value,
        "group": group,
        "round": round_no,
        "round_name": round_name,
        "slot": slot,
        "home": home or {"participant_id": None, "name": None, "source": None},
        "away": away or {"participant_id": None, "name": None, "source": None},
        "status": status.value,
        "home_score": None,
        "away_score": None,
        "sets": [],
        "winner_id": None,
        "loser_id": None,
        "is_draw": False,
        "detail": {},
        "court": None,
        "scheduled_at": None,
        "completed_at": None,
        "next_ref": None,
        "next_slot": None,
        "loser_next_ref": None,
        "loser_next_slot": None,
    }


def side(participant: Participant | None, source: str | None = None) -> dict:
    if participant is None:
        return {"participant_id": None, "name": None, "source": source, "seed": None}
    return {
        "participant_id": participant["pid"],
        "name": participant["name"],
        "source": source,
        "seed": participant.get("seed"),
    }


def order_participants(participants: list[Participant], seeding: str) -> list[Participant]:
    entries = list(participants)
    if seeding == "random":
        random.shuffle(entries)
    elif seeding == "seeded":
        entries.sort(key=lambda p: (p.get("seed") is None, p.get("seed") or 0))
    return entries


def bracket_size(count: int) -> int:
    return 1 if count <= 1 else 2 ** math.ceil(math.log2(count))


def seed_slots(size: int) -> list[int]:
    """Standard bracket seeding: [1, 8, 5, 4, 3, 6, 7, 2] for a size of 8."""
    slots = [1]
    while len(slots) < size:
        pairs = len(slots) * 2 + 1
        slots = [x for s in slots for x in (s, pairs - s)]
    return slots


def knockout_round_name(remaining: int) -> str:
    return {2: "Final", 4: "Semi-final", 8: "Quarter-final"}.get(remaining, f"Round of {remaining}")


def pair_round_robin(entries: list[Any]) -> list[list[tuple[Any, Any]]]:
    """Circle method. Returns a list of rounds, each a list of (home, away) pairs.

    A ``None`` entry is inserted for an odd number of participants; pairings
    against it are dropped, which gives that participant the bye for the round.
    """
    players: list[Any] = list(entries)
    if len(players) < 2:
        return []
    if len(players) % 2:
        players.append(None)

    half = len(players) // 2
    rounds: list[list[tuple[Any, Any]]] = []
    rotating = players[1:]

    for round_index in range(len(players) - 1):
        arrangement = [players[0]] + rotating
        pairs = []
        for i in range(half):
            home, away = arrangement[i], arrangement[-(i + 1)]
            if home is None or away is None:
                continue
            # alternate home/away so nobody is always the home side
            pairs.append((home, away) if (round_index + i) % 2 == 0 else (away, home))
        rounds.append(pairs)
        rotating = rotating[-1:] + rotating[:-1]
    return rounds


def flatten(rounds: Iterable[list[tuple[Any, Any]]]) -> list[tuple[Any, Any]]:
    return [pair for rnd in rounds for pair in rnd]
