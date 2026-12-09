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


def generate(
    participants: list[Participant],
    seeding: str = "as_entered",
    use_seed_slots: bool = True,
    round_offset: int = 0,
    ref_prefix: str = "",
) -> list[Plan]:
    if len(participants) < 2:
        return []

    wb_prefix = f"{ref_prefix}-WB" if ref_prefix else "WB"
    lb_prefix = f"{ref_prefix}-LB" if ref_prefix else "LB"
    gf_ref = f"{ref_prefix}-GF-1" if ref_prefix else "GF-1"

    winners = generate_single(
        participants,
        seeding=seeding,
        ref_prefix=wb_prefix,
        stage=Stage.main,
        use_seed_slots=use_seed_slots,
        round_offset=round_offset,
    )
    plans: list[Plan] = list(winners)
    wb_rounds = max(p["round"] for p in winners) - round_offset
    by_wb_round: dict[int, list[Plan]] = {
        r: sorted([p for p in winners if p["round"] == round_offset + r], key=lambda p: p["slot"])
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

    def wire_source(src: tuple[str, Plan], target: Plan, slot: str) -> None:
        kind, source_plan = src
        if kind == "winner":
            feed_winner(source_plan, target, slot)
        else:
            feed_loser(source_plan, target, slot)

    lb_index = 0
    play_order = 1  # WB round 1 goes first

    def add_lb(slot: int) -> Plan:
        plan = match_plan(
            ref=f"{lb_prefix}-R{lb_index}-{slot}",
            stage=Stage.losers,
            round_no=round_offset + play_order,
            round_name=f"Losers · Round {lb_index}",
            slot=slot,
            status=MatchStatus.pending,
        )
        plans.append(plan)
        return plan

    current: list[tuple[str, Plan] | None] = []
    opening = by_wb_round[1]

    if wb_rounds == 1:
        wb1 = opening[0]
        current = [("wb_loser", wb1)] if wb1["status"] != MatchStatus.bye.value else [None]
    else:
        pairs = [opening[i : i + 2] for i in range(0, len(opening), 2)]
        has_opening_lb = any(
            len([m for m in pair if m["status"] != MatchStatus.bye.value]) == 2
            for pair in pairs
        )
        if has_opening_lb:
            play_order += 1
            lb_index += 1
        slot_no = 0
        for pair in pairs:
            real = [m for m in pair if m["status"] != MatchStatus.bye.value]
            if len(real) == 2:
                slot_no += 1
                match = add_lb(slot_no)
                feed_loser(real[0], match, "home")
                feed_loser(real[1], match, "away")
                current.append(("winner", match))
            elif len(real) == 1:
                current.append(("wb_loser", real[0]))
            else:
                current.append(None)

        for wb_round in range(2, wb_rounds + 1):
            play_order += 1
            droppers = by_wb_round[wb_round]
            for plan in droppers:
                plan["round"] = round_offset + play_order

            has_minor_lb = any(
                survivor is not None and droppers[index % len(droppers)]["status"] != MatchStatus.bye.value
                for index, survivor in enumerate(current)
            )
            if has_minor_lb:
                play_order += 1
                lb_index += 1

            minor: list[tuple[str, Plan] | None] = []
            slot_no = 0
            for index, survivor in enumerate(current):
                dropper = droppers[index % len(droppers)]
                dropper_real = dropper["status"] != MatchStatus.bye.value
                if survivor is not None and dropper_real:
                    slot_no += 1
                    match = add_lb(slot_no)
                    wire_source(survivor, match, "home")
                    feed_loser(dropper, match, "away")
                    minor.append(("winner", match))
                elif survivor is not None:
                    minor.append(survivor)
                elif dropper_real:
                    minor.append(("wb_loser", dropper))
                else:
                    minor.append(None)
            current = minor

            if len(current) > 1:
                major_pairs = [current[i : i + 2] for i in range(0, len(current), 2)]
                has_major_lb = any(
                    len([src for src in pair if src is not None]) == 2
                    for pair in major_pairs
                )
                if has_major_lb:
                    play_order += 1
                    lb_index += 1
                major: list[tuple[str, Plan] | None] = []
                slot_no = 0
                for pair in major_pairs:
                    active = [src for src in pair if src is not None]
                    if len(active) == 2:
                        slot_no += 1
                        match = add_lb(slot_no)
                        wire_source(active[0], match, "home")
                        wire_source(active[1], match, "away")
                        major.append(("winner", match))
                    elif len(active) == 1:
                        major.append(active[0])
                    else:
                        major.append(None)
                current = major

    grand = match_plan(
        ref=gf_ref,
        stage=Stage.grand_final,
        round_no=round_offset + play_order + 1,
        round_name="Grand final",
        slot=1,
        status=MatchStatus.pending,
    )
    plans.append(grand)
    feed_winner(by_wb_round[wb_rounds][0], grand, "home")
    if current and current[0] is not None:
        wire_source(current[0], grand, "away")
    return plans
