from pydantic import Field

from app.models.common import ApiModel


class TeamCreate(ApiModel):
    name: str = Field(min_length=2, max_length=80)
    sport_key: str
    captain_id: str | None = None
    member_ids: list[str] = Field(default_factory=list)
    color: str | None = None
    home_venue: str | None = None


class TeamUpdate(ApiModel):
    name: str | None = None
    captain_id: str | None = None
    member_ids: list[str] | None = None
    color: str | None = None
    home_venue: str | None = None


class TeamOut(ApiModel):
    id: str
    name: str
    slug: str
    sport_key: str
    captain_id: str | None = None
    member_ids: list[str] = []
    color: str | None = None
    home_venue: str | None = None
    created_by: str | None = None
