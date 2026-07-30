"""Winners bracket, losers bracket and a grand final.

Losing once drops a participant into the losers bracket; losing twice ends
their run. Losers rounds alternate between *minor* rounds (losers-bracket
survivors meet the players who just dropped out of the winners bracket) and
*major* rounds (survivors meet each other).

Round numbers are assigned in playing order across both brackets, so a
schedule built from ``round`` runs in a sensible sequence:
WB1, LB1, WB2, LB2, LB3, WB3, LB4, grand final.
"""
from __future__ import annotations

from app.models.common import MatchStatus, Stage
from app.services.formats.base import Participant, Plan, match_plan
from app.services.formats.single_elimination import generate as generate_single


def generate(participants: list[Participant], seeding: str = "as_entered") -> list[Plan]:
    if len(participants) < 2:
        return []

    winners = generate_single(participants, seeding=seeding, ref_prefix="WB", stage=Stage.main)
    plans: list[Plan] = list(winners)
    wb_rounds = max(p["round"] for p in winners)
    by_wb_round: dict[int, list[Plan]] = {
        r: sorted([p for p in winners if p["round"] == r], key=lambda p: p["slot"])
        for r in range(1, wb_rounds + 1)
    }
    for plan in winners:
        plan["round_name"] = f"Winners · {plan['round_name']}"

    def feed_loser(source: Plan, target: Plan, slot: str) -> None:
        source["loser_next_ref"] = target["ref"]
        source["loser_next_slot"] = slot
        target[slot]["source"] = f"Loser of {source['round_name']} {source['slot']}"

    def feed_winner(source: Plan, target: Plan, slot: str) -> None:
        source["next_ref"] = target["ref"]
        source["next_slot"] = slot
        target[slot]["source"] = f"Winner of {source['round_name']} {source['slot']}"

    lb_index = 0
    play_order = 1  # WB round 1 goes first

    def add_lb(slot: int) -> Plan:
        plan = match_plan(
            ref=f"LB-R{lb_index}-{slot}",
            stage=Stage.losers,
            round_no=play_order,
            round_name=f"Losers · Round {lb_index}",
            slot=slot,
            status=MatchStatus.pending,
        )
        plans.append(plan)
        return plan

    # losers of the opening winners round pair up
    lb_index, play_order = 1, 2
    current: list[Plan] = []
    opening = by_wb_round[1]
    for index in range(0, len(opening), 2):
        match = add_lb(index // 2 + 1)
        feed_loser(opening[index], match, "home")
        feed_loser(opening[index + 1], match, "away")
        current.append(match)

    for wb_round in range(2, wb_rounds + 1):
        play_order += 1
        droppers = by_wb_round[wb_round]
        for plan in droppers:
            plan["round"] = play_order

        play_order += 1
        lb_index += 1
        minor: list[Plan] = []
        for index, survivor in enumerate(current):
            match = add_lb(index + 1)
            feed_winner(survivor, match, "home")
            feed_loser(droppers[index % len(droppers)], match, "away")
            minor.append(match)
        current = minor

        if len(current) > 1:
            play_order += 1
            lb_index += 1
            major: list[Plan] = []
            for index in range(0, len(current), 2):
                match = add_lb(index // 2 + 1)
                feed_winner(current[index], match, "home")
                feed_winner(current[index + 1], match, "away")
                major.append(match)
            current = major

    grand = match_plan(
        ref="GF-1",
        stage=Stage.grand_final,
        round_no=play_order + 1,
        round_name="Grand final",
        slot=1,
        status=MatchStatus.pending,
    )
    plans.append(grand)
    feed_winner(by_wb_round[wb_rounds][0], grand, "home")
    feed_winner(current[0], grand, "away")
    return plans
