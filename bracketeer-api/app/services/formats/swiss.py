"""Swiss pairing: fixed number of rounds, opponents matched on running score."""
from __future__ import annotations

from app.models.common import MatchStatus, Stage
from app.services.formats.base import (
    Participant,
    Plan,
    match_plan,
    order_participants,
    side,
)


def _pair_key(a: str, b: str) -> tuple[str, str]:
    return (a, b) if a < b else (b, a)


def _find_rematch_free_pairs(
    remaining: list[Participant],
    played: set[tuple[str, str]],
) -> list[tuple[Participant, Participant]] | None:
    if not remaining:
        return []
    home = remaining[0]
    rest = remaining[1:]
    for idx, away in enumerate(rest):
        if _pair_key(home["pid"], away["pid"]) in played:
            continue
        sub = _find_rematch_free_pairs(rest[:idx] + rest[idx + 1 :], played)
        if sub is not None:
            return [(home, away)] + sub
    return None


def generate_round(
    participants: list[Participant],
    round_no: int,
    played: set[tuple[str, str]] | None = None,
    byes: set[str] | None = None,
    seeding: str = "as_entered",
    ranked: list[str] | None = None,
) -> list[Plan]:
    """Pair one Swiss round.

    ``ranked`` is the current standings order (best first). For round one it is
    unset and the seeding order is used, folding the field in half so the top
    seed meets the middle of the table.
    """
    played = played or set()
    byes = byes or set()
    by_pid = {p["pid"]: p for p in participants}

    bye_player: Participant | None = None
    if ranked:
        pool = [by_pid[pid] for pid in ranked if pid in by_pid]
        pool += [p for p in participants if p["pid"] not in set(ranked)]
    else:
        ordered = order_participants(participants, seeding)
        if len(ordered) % 2:
            for candidate in reversed(ordered):
                if candidate["pid"] not in byes:
                    bye_player = candidate
                    break
            bye_player = bye_player or ordered[-1]
            ordered = [p for p in ordered if p["pid"] != bye_player["pid"]]
        half = (len(ordered) + 1) // 2
        pool = [x for pair in zip(ordered[:half], ordered[half:] + [None] * half) for x in pair if x]

    plans: list[Plan] = []
    if len(pool) % 2:
        for candidate in reversed(pool):
            if candidate["pid"] not in byes:
                bye_player = candidate
                break
        bye_player = bye_player or pool[-1]
        pool = [p for p in pool if p["pid"] != bye_player["pid"]]

    paired = _find_rematch_free_pairs(list(pool), played)
    if paired is None:
        # Fallback to greedy pairing when a rematch-free matching is impossible
        paired = []
        remaining = list(pool)
        while remaining:
            home = remaining.pop(0)
            opponent_index = next(
                (
                    i
                    for i, other in enumerate(remaining)
                    if _pair_key(home["pid"], other["pid"]) not in played
                ),
                0 if remaining else None,
            )
            if opponent_index is None:
                break
            paired.append((home, remaining.pop(opponent_index)))

    slot = 0
    for home, away in paired:
        slot += 1
        plans.append(
            match_plan(
                ref=f"SW-R{round_no}-{slot}",
                stage=Stage.league,
                round_no=round_no,
                round_name=f"Swiss round {round_no}",
                slot=slot,
                home=side(home),
                away=side(away),
            )
        )

    if bye_player:
        slot += 1
        plan = match_plan(
            ref=f"SW-R{round_no}-BYE",
            stage=Stage.league,
            round_no=round_no,
            round_name=f"Swiss round {round_no}",
            slot=slot,
            home=side(bye_player),
            away=side(None, source="Bye"),
            status=MatchStatus.bye,
        )
        plan["winner_id"] = bye_player["pid"]
        plan["detail"] = {"bye": True}
        plans.append(plan)

    return plans


def generate(participants: list[Participant], seeding: str = "as_entered", **_: object) -> list[Plan]:
    """Only round one is fixed up front; later rounds depend on results."""
    if len(participants) < 2:
        return []
    return generate_round(participants, round_no=1, seeding=seeding)
