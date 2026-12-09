"""Turn a submitted score into a result, using the sport's scoring profile."""
from __future__ import annotations

from app.models.common import MatchStatus, Stage

KNOCKOUT_STAGES = {
    Stage.main.value,
    Stage.losers.value,
    Stage.grand_final.value,
    Stage.third_place.value,
}

DEFAULT_PROFILE = {
    "unit": "points",
    "mode": "single",
    "allow_draw": False,
    "points_win": 3,
    "points_draw": 1,
    "points_loss": 0,
    "tiebreakers": ["points", "diff", "scored", "wins"],
}


class ScoringError(ValueError):
    pass


def resolve_result(
    submission: dict,
    home_id: str | None,
    away_id: str | None,
    profile: dict | None = None,
    stage: str | None = None,
) -> dict:
    """Return the fields to persist on the match document."""
    profile = {**DEFAULT_PROFILE, **(profile or {})}
    status = submission.get("status", MatchStatus.completed.value)

    if status == MatchStatus.walkover.value:
        winner = submission.get("walkover_winner")
        if winner not in {home_id, away_id} or winner is None:
            raise ScoringError("A walkover needs the winning participant")
        loser = away_id if winner == home_id else home_id
        return {
            "status": status,
            "home_score": None,
            "away_score": None,
            "sets": [],
            "winner_id": winner,
            "loser_id": loser,
            "is_draw": False,
            "detail": submission.get("detail", {}),
        }

    sets = submission.get("sets") or []
    home_score = submission.get("home_score")
    away_score = submission.get("away_score")

    if profile["mode"] == "sets":
        if not sets:
            raise ScoringError("This sport is scored in sets, add at least one set")
        for s in sets:
            if s["home"] < 0 or s["away"] < 0:
                raise ScoringError("Set scores cannot be negative")
            if s["home"] == s["away"] and not profile["allow_draw"]:
                raise ScoringError("Sets cannot end in a tie")
        home_score = sum(1 for s in sets if s["home"] > s["away"])
        away_score = sum(1 for s in sets if s["away"] > s["home"])
    elif home_score is None or away_score is None:
        raise ScoringError("Both scores are required")

    if status in {MatchStatus.live.value, MatchStatus.scheduled.value}:
        return {
            "status": status,
            "home_score": home_score,
            "away_score": away_score,
            "sets": sets,
            "winner_id": None,
            "loser_id": None,
            "is_draw": False,
            "detail": submission.get("detail", {}),
        }

    if home_score == away_score:
        if stage in KNOCKOUT_STAGES:
            raise ScoringError("Knockout matches must have a winner, play a decider")
        if not profile["allow_draw"]:
            raise ScoringError("A draw is not a valid result for this sport, play a decider")
        return {
            "status": MatchStatus.completed.value,
            "home_score": home_score,
            "away_score": away_score,
            "sets": sets,
            "winner_id": None,
            "loser_id": None,
            "is_draw": True,
            "detail": submission.get("detail", {}),
        }

    home_won = home_score > away_score
    return {
        "status": MatchStatus.completed.value,
        "home_score": home_score,
        "away_score": away_score,
        "sets": sets,
        "winner_id": home_id if home_won else away_id,
        "loser_id": away_id if home_won else home_id,
        "is_draw": False,
        "detail": submission.get("detail", {}),
    }
