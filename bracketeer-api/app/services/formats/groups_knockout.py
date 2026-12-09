"""Group stage into a knockout bracket, the World Cup shape."""
from __future__ import annotations

from string import ascii_uppercase

from app.models.common import Stage, TournamentFormat
from app.services.formats import double_elimination, round_robin, single_elimination
from app.services.formats.base import Participant, Plan, order_participants


def split_groups(participants: list[Participant], groups_count: int, seeding: str) -> dict[str, list[Participant]]:
    entries = order_participants(participants, seeding)
    groups_count = max(1, min(groups_count, len(entries)))
    groups: dict[str, list[Participant]] = {ascii_uppercase[i]: [] for i in range(groups_count)}
    labels = list(groups)
    # snake draft keeps the strongest entries apart
    for index, entry in enumerate(entries):
        row, position = divmod(index, groups_count)
        label = labels[position] if row % 2 == 0 else labels[groups_count - 1 - position]
        groups[label].append(entry)
    return groups


def qualifier_sources(group_labels: list[str], advance_per_group: int) -> list[dict]:
    sources: list[dict] = []
    for position in range(1, advance_per_group + 1):
        for label in group_labels:
            sources.append({"source": f"Group {label} #{position}", "group": label, "position": position})
    return sources


def generate(
    participants: list[Participant],
    groups_count: int = 2,
    advance_per_group: int = 2,
    legs: int = 1,
    seeding: str = "as_entered",
    third_place_match: bool = False,
    knockout_format: str = TournamentFormat.single_elimination.value,
) -> list[Plan]:
    groups = split_groups(participants, groups_count, seeding)
    plans: list[Plan] = []

    max_rounds = 0
    for label, members in groups.items():
        group_plans = round_robin.generate(
            members,
            legs=legs,
            seeding="as_entered",
            stage=Stage.group,
            group=label,
            ref_prefix=f"G{label}",
        )
        for plan in group_plans:
            plan["round_name"] = f"Group {label} · {plan['round_name']}"
        max_rounds = max(max_rounds, max((p["round"] for p in group_plans), default=0))
        plans.extend(group_plans)

    advance = min(advance_per_group, min((len(m) for m in groups.values()), default=0))
    sources = qualifier_sources(list(groups), advance)
    if len(sources) >= 2:
        if knockout_format == TournamentFormat.double_elimination.value:
            knockout = double_elimination.generate(
                sources,
                seeding="as_entered",
                use_seed_slots=True,
                round_offset=max_rounds,
                ref_prefix="KO",
            )
        else:
            knockout = single_elimination.generate(
                sources,
                seeding="as_entered",
                third_place_match=third_place_match,
                stage=Stage.main,
                ref_prefix="KO",
                use_seed_slots=True,
                round_offset=max_rounds,
            )
        plans.extend(knockout)
    return plans
