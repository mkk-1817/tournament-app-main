from pydantic import Field

from app.models.common import ApiModel


class ScoringProfile(ApiModel):
    """How a raw result is read for this sport.

    unit          - what a single number on the scoreboard means (points, runs, goals)
    mode          - "single": one score per side; "sets": winner takes most sets/games
    allow_draw    - whether equal scores are a legal result
    points_win/draw/loss - league table points
    tiebreakers   - ordered standings tiebreakers applied after points
    """

    unit: str = "points"
    mode: str = "single"
    sets_to_win: int | None = None
    target_score: int | None = None
    allow_draw: bool = False
    points_win: int = 3
    points_draw: int = 1
    points_loss: int = 0
    tiebreakers: list[str] = Field(default_factory=lambda: ["points", "diff", "scored", "wins"])


class SportCreate(ApiModel):
    key: str = Field(min_length=2, max_length=40)
    name: str
    icon: str | None = None
    team_size: int = 1
    default_format: str = "round_robin"
    scoring: ScoringProfile = ScoringProfile()


class SportOut(SportCreate):
    id: str
