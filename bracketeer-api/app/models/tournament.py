from datetime import datetime

from pydantic import Field, field_validator

from app.models.common import (
    ApiModel,
    ParticipantType,
    TournamentFormat,
    TournamentStatus,
)


class Participant(ApiModel):
    """A team or an individual entered into a tournament."""

    ref_id: str | None = None       # users._id or teams._id, null for a guest entry
    type: ParticipantType = ParticipantType.team
    name: str
    seed: int | None = None
    color: str | None = None


class TournamentConfig(ApiModel):
    legs: int = Field(default=1, ge=1, le=4, description="Times every pairing meets in a league")
    groups_count: int = Field(default=2, ge=1, le=32)
    advance_per_group: int = Field(default=2, ge=1, le=8)
    knockout_format: TournamentFormat = TournamentFormat.single_elimination
    swiss_rounds: int = Field(default=5, ge=1, le=20)
    third_place_match: bool = False
    best_of: int = Field(default=1, ge=1, le=9)
    seeding: str = Field(default="as_entered", pattern="^(as_entered|random|seeded)$")
    team_size: int | None = Field(default=None, ge=1, le=100, description="Players per team or side")
    # league table points, when unset the sport's profile is used
    points_win: int | None = None
    points_draw: int | None = None
    points_loss: int | None = None
    # auto scheduling
    courts: int = Field(default=1, ge=1, le=32)
    match_minutes: int = Field(default=30, ge=5, le=480)


class TournamentCreate(ApiModel):
    name: str = Field(min_length=3, max_length=120)
    sport_key: str
    format: TournamentFormat
    participant_type: ParticipantType = ParticipantType.team
    description: str | None = None
    venue: str | None = None
    starts_at: datetime | None = None
    config: TournamentConfig = TournamentConfig()
    participants: list[Participant] = Field(default_factory=list)

    @field_validator("participants")
    @classmethod
    def unique_names(cls, value: list[Participant]) -> list[Participant]:
        names = [p.name.strip().lower() for p in value]
        if len(names) != len(set(names)):
            raise ValueError("Participant names must be unique within a tournament")
        return value


class TournamentUpdate(ApiModel):
    name: str | None = None
    description: str | None = None
    venue: str | None = None
    starts_at: datetime | None = None
    status: TournamentStatus | None = None
    config: TournamentConfig | None = None


class ParticipantsUpdate(ApiModel):
    participants: list[Participant]

    @field_validator("participants")
    @classmethod
    def unique_names(cls, value: list[Participant]) -> list[Participant]:
        names = [p.name.strip().lower() for p in value]
        if len(names) != len(set(names)):
            raise ValueError("Participant names must be unique within a tournament")
        return value


class ParticipantOut(Participant):
    pid: str | None = None


class TournamentOut(ApiModel):
    id: str
    name: str
    slug: str
    sport_key: str
    format: TournamentFormat
    participant_type: ParticipantType
    status: TournamentStatus
    description: str | None = None
    venue: str | None = None
    starts_at: datetime | None = None
    config: TournamentConfig
    participants: list[ParticipantOut]
    created_by: str | None = None
    created_at: datetime | None = None


class StandingRow(ApiModel):
    participant_id: str
    name: str
    group: str | None = None
    played: int = 0
    wins: int = 0
    draws: int = 0
    losses: int = 0
    scored: int = 0
    conceded: int = 0
    diff: int = 0
    points: int = 0
    form: list[str] = []
    rank: int = 0
