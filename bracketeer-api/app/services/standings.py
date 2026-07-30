"""League tables built from completed matches."""
from __future__ import annotations

from typing import Any

from app.models.common import MatchStatus, Stage

COUNTED_STATUSES = {MatchStatus.completed.value, MatchStatus.walkover.value, MatchStatus.bye.value}
TABLE_STAGES = {Stage.league.value, Stage.group.value}

# tiebreaker -> (row key, descending?)
TIEBREAKERS: dict[str, tuple[str, bool]] = {
    "points": ("points", True),
    "wins": ("wins", True),
    "diff": ("diff", True),
    "scored": ("scored", True),
    "conceded": ("conceded", False),
    "played": ("played", False),
}


def _blank(participant: dict, group: str | None = None) -> dict[str, Any]:
    return {
        "participant_id": participant["pid"],
        "name": participant["name"],
        "group": group,
        "played": 0,
        "wins": 0,
        "draws": 0,
        "losses": 0,
        "scored": 0,
        "conceded": 0,
        "diff": 0,
        "points": 0,
        "form": [],
        "rank": 0,
    }


def compute(
    participants: list[dict],
    matches: list[dict],
    points: dict[str, int] | None = None,
    tiebreakers: list[str] | None = None,
    grouped: bool = False,
) -> list[dict]:
    points = {"win": 3, "draw": 1, "loss": 0, **(points or {})}
    tiebreakers = tiebreakers or ["points", "diff", "scored", "wins"]

    group_of: dict[str, str | None] = {}
    if grouped:
        for match in matches:
            if match.get("group"):
                for key in ("home", "away"):
                    pid = (match.get(key) or {}).get("participant_id")
                    if pid:
                        group_of[pid] = match["group"]

    rows: dict[str, dict] = {
        p["pid"]: _blank(p, group_of.get(p["pid"])) for p in participants
    }

    ordered = sorted(
        [m for m in matches if m.get("status") in COUNTED_STATUSES and m.get("stage") in TABLE_STAGES],
        key=lambda m: (m.get("round", 0), m.get("slot", 0)),
    )

    for match in ordered:
        home_id = (match.get("home") or {}).get("participant_id")
        away_id = (match.get("away") or {}).get("participant_id")

        if match["status"] == MatchStatus.bye.value:
            winner = match.get("winner_id") or home_id
            if winner in rows:
                row = rows[winner]
                row["played"] += 1
                row["wins"] += 1
                row["points"] += points["win"]
                row["form"].append("B")
            continue

        if home_id not in rows or away_id not in rows:
            continue

        home, away = rows[home_id], rows[away_id]
        home_score = match.get("home_score") or 0
        away_score = match.get("away_score") or 0

        for row, scored, conceded in ((home, home_score, away_score), (away, away_score, home_score)):
            row["played"] += 1
            row["scored"] += scored
            row["conceded"] += conceded

        if match.get("is_draw"):
            for row in (home, away):
                row["draws"] += 1
                row["points"] += points["draw"]
                row["form"].append("D")
        else:
            winner_id = match.get("winner_id")
            winner = rows.get(winner_id, home)
            loser = away if winner is home else home
            winner["wins"] += 1
            winner["points"] += points["win"]
            winner["form"].append("W")
            loser["losses"] += 1
            loser["points"] += points["loss"]
            loser["form"].append("L")

    table = list(rows.values())
    for row in table:
        row["diff"] = row["scored"] - row["conceded"]
        row["form"] = row["form"][-5:]

    def sort_key(row: dict) -> tuple:
        key: list[Any] = []
        for name in tiebreakers:
            field, descending = TIEBREAKERS.get(name, ("points", True))
            value = row.get(field, 0)
            key.append(-value if descending else value)
        key.append(row["name"].lower())
        return tuple(key)

    table.sort(key=sort_key)
    if grouped:
        table.sort(key=lambda r: (r["group"] or "", sort_key(r)))
        counters: dict[str | None, int] = {}
        for row in table:
            counters[row["group"]] = counters.get(row["group"], 0) + 1
            row["rank"] = counters[row["group"]]
    else:
        for index, row in enumerate(table, start=1):
            row["rank"] = index
    return table


def qualifiers(table: list[dict], advance_per_group: int) -> dict[str, str]:
    """Map "Group A #1" -> participant_id for a finished group stage."""
    result: dict[str, str] = {}
    for row in table:
        if row["group"] and row["rank"] <= advance_per_group:
            result[f"Group {row['group']} #{row['rank']}"] = row["participant_id"]
    return result
