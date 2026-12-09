from datetime import datetime

from pydantic import Field

from app.models.common import ApiModel, MatchStatus, Stage


class Side(ApiModel):
    participant_id: str | None = None   # local id used inside the tournament
    name: str | None = None
    source: str | None = None           # e.g. "Winner of QF1" while pending
    seed: int | None = None


class SetScore(ApiModel):
    home: int = Field(ge=0)
    away: int = Field(ge=0)


class MatchOut(ApiModel):
    id: str
    tournament_id: str
    stage: Stage
    group: str | None = None
    round: int
    round_name: str
    slot: int
    home: Side
    away: Side
    status: MatchStatus
    home_score: int | None = None
    away_score: int | None = None
    sets: list[SetScore] = []
    winner_id: str | None = None
    loser_id: str | None = None
    is_draw: bool = False
    detail: dict = {}
    court: str | None = None
    scheduled_at: datetime | None = None
    completed_at: datetime | None = None
    next_match_id: str | None = None
    next_slot: str | None = None
    loser_next_match_id: str | None = None
    loser_next_slot: str | None = None


class ScoreSubmit(ApiModel):
    home_score: int | None = Field(default=None, ge=0)
    away_score: int | None = Field(default=None, ge=0)
    sets: list[SetScore] = Field(default_factory=list)
    detail: dict = Field(default_factory=dict, description="Sport specific extras, e.g. overs, aces")
    status: MatchStatus = MatchStatus.completed
    walkover_winner: str | None = Field(default=None, description="participant_id awarded the walkover")


class MatchSchedule(ApiModel):
    scheduled_at: datetime | None = None
    court: str | None = None
