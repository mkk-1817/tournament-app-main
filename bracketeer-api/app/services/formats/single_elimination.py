"""Knockout bracket with byes, optional third place play-off."""
from __future__ import annotations

import math

from app.models.common import MatchStatus, Stage
from app.services.formats.base import (
    Participant,
    Plan,
    bracket_size,
    knockout_round_name,
    match_plan,
    order_participants,
    seed_slots,
    side,
)


def entry_side(entry: dict | None) -> dict:
    """Entries are either real participants or placeholders like {"source": "Winner Group A"}."""
    if entry is None:
        return side(None)
    if entry.get("pid"):
        return side(entry)
    return side(None, source=entry.get("source"))


def build_first_round_entries(
    participants: list[Participant], seeding: str, use_seed_slots: bool = True
) -> list[dict | None]:
    entries = order_participants(participants, seeding)
    size = bracket_size(len(entries))
    if not use_seed_slots:
        return list(entries) + [None] * (size - len(entries))
    ordered: list[dict | None] = []
    for seed in seed_slots(size):
        ordered.append(entries[seed - 1] if seed <= len(entries) else None)
    return ordered


def generate(
    participants: list[Participant],
    seeding: str = "as_entered",
    third_place_match: bool = False,
    stage: Stage = Stage.main,
    ref_prefix: str = "KO",
    use_seed_slots: bool = True,
    round_offset: int = 0,
) -> list[Plan]:
    if len(participants) < 2:
        return []

    ordered = build_first_round_entries(participants, seeding, use_seed_slots)
    size = len(ordered)
    rounds = int(math.log2(size))
    plans: list[Plan] = []
    by_ref: dict[str, Plan] = {}

    for round_index in range(1, rounds + 1):
        count = size // (2 ** round_index)
        remaining = count * 2
        for slot in range(1, count + 1):
            ref = f"{ref_prefix}-R{round_index}-{slot}"
            plan = match_plan(
                ref=ref,
                stage=stage,
                round_no=round_offset + round_index,
                round_name=knockout_round_name(remaining),
                slot=slot,
                status=MatchStatus.scheduled if round_index == 1 else MatchStatus.pending,
            )
            if round_index < rounds:
                plan["next_ref"] = f"{ref_prefix}-R{round_index + 1}-{(slot + 1) // 2}"
                plan["next_slot"] = "home" if slot % 2 else "away"
            plans.append(plan)
            by_ref[ref] = plan

    # seat the first round
    for slot in range(1, size // 2 + 1):
        plan = by_ref[f"{ref_prefix}-R1-{slot}"]
        home, away = ordered[(slot - 1) * 2], ordered[(slot - 1) * 2 + 1]
        plan["home"] = entry_side(home)
        plan["away"] = entry_side(away)
        if home and away:
            continue
        if not home and not away:
            plan["status"] = MatchStatus.bye.value
            continue
        # one side missing: the present side walks into the next round
        winner = home or away
        plan["status"] = MatchStatus.bye.value
        plan["winner_id"] = winner.get("pid")
        if plan["next_ref"]:
            nxt = by_ref[plan["next_ref"]]
            if winner.get("pid"):
                nxt[plan["next_slot"]] = side(winner)
            elif winner.get("source"):
                nxt[plan["next_slot"]] = side(None, source=winner["source"])

    # placeholder labels for the later rounds
    for plan in plans:
        if not plan["next_ref"]:
            continue
        nxt = by_ref[plan["next_ref"]]
        target = nxt[plan["next_slot"]]
        if target["participant_id"] is None and target["source"] is None:
            target["source"] = f"Winner of {plan['round_name']} {plan['slot']}"

    if third_place_match and rounds >= 2:
        semis = [p for p in plans if p["round"] == round_offset + rounds - 1]
        third = match_plan(
            ref=f"{ref_prefix}-3RD",
            stage=Stage.third_place,
            round_no=round_offset + rounds,
            round_name="Third place",
            slot=2,
            status=MatchStatus.pending,
        )
        for index, semi in enumerate(semis[:2]):
            semi["loser_next_ref"] = third["ref"]
            semi["loser_next_slot"] = "home" if index == 0 else "away"
            target = third["home"] if index == 0 else third["away"]
            target["source"] = f"Loser of {semi['round_name']} {semi['slot']}"
        plans.append(third)

    return plans
