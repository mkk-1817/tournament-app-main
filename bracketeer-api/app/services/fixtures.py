"""Dispatch a tournament to the right fixture generator."""
from __future__ import annotations

from app.models.common import TournamentFormat
from app.services.formats import (
    double_elimination,
    groups_knockout,
    round_robin,
    single_elimination,
    swiss,
)
from app.services.formats.base import Participant, Plan

FORMAT_LABELS = {
    TournamentFormat.round_robin.value: "Round robin",
    TournamentFormat.single_elimination.value: "Single elimination",
    TournamentFormat.double_elimination.value: "Double elimination",
    TournamentFormat.swiss.value: "Swiss",
    TournamentFormat.groups_knockout.value: "Groups + knockout",
    TournamentFormat.ladder.value: "Ladder",
}


def generate_fixtures(fmt: str, participants: list[Participant], config: dict) -> list[Plan]:
    seeding = config.get("seeding", "as_entered")

    if fmt == TournamentFormat.round_robin.value:
        return round_robin.generate(participants, legs=config.get("legs", 1), seeding=seeding)

    if fmt == TournamentFormat.single_elimination.value:
        return single_elimination.generate(
            participants,
            seeding=seeding,
            third_place_match=config.get("third_place_match", False),
        )

    if fmt == TournamentFormat.double_elimination.value:
        return double_elimination.generate(participants, seeding=seeding)

    if fmt == TournamentFormat.swiss.value:
        return swiss.generate(participants, seeding=seeding)

    if fmt == TournamentFormat.groups_knockout.value:
        return groups_knockout.generate(
            participants,
            groups_count=config.get("groups_count", 2),
            advance_per_group=config.get("advance_per_group", 2),
            legs=config.get("legs", 1),
            seeding=seeding,
            third_place_match=config.get("third_place_match", False),
            knockout_format=config.get("knockout_format", TournamentFormat.single_elimination.value),
        )

    if fmt == TournamentFormat.ladder.value:
        return []  # ladder matches are added as challenges are agreed

    raise ValueError(f"Unsupported tournament format: {fmt}")
