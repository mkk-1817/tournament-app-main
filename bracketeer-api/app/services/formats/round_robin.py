"""Everyone plays everyone, once per leg."""
from __future__ import annotations

from app.models.common import Stage
from app.services.formats.base import (
    Participant,
    Plan,
    match_plan,
    order_participants,
    pair_round_robin,
    side,
)


def generate(
    participants: list[Participant],
    legs: int = 1,
    seeding: str = "as_entered",
    stage: Stage = Stage.league,
    group: str | None = None,
    round_offset: int = 0,
    ref_prefix: str = "RR",
) -> list[Plan]:
    entries = order_participants(participants, seeding)
    if len(entries) < 2:
        return []

    plans: list[Plan] = []
    base_rounds = pair_round_robin(entries)
    round_no = round_offset

    for leg in range(legs):
        for rnd in base_rounds:
            round_no += 1
            label = f"Round {round_no}" if legs == 1 else f"Leg {leg + 1} · Round {round_no}"
            for slot, (home, away) in enumerate(rnd, start=1):
                if leg % 2:  # reverse fixtures on even legs
                    home, away = away, home
                plans.append(
                    match_plan(
                        ref=f"{ref_prefix}-{round_no}-{slot}",
                        stage=stage,
                        round_no=round_no,
                        round_name=label,
                        slot=slot,
                        home=side(home),
                        away=side(away),
                        group=group,
                    )
                )
    return plans
