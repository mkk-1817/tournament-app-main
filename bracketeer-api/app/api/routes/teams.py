import re

from fastapi import APIRouter, HTTPException, Query, status

from app.core.deps import CurrentUser, ensure_owner_or_admin
from app.db import mongo
from app.models.common import now, serialize, slugify, to_object_id
from app.models.team import TeamCreate, TeamOut, TeamUpdate

router = APIRouter(prefix="/teams", tags=["teams"])


async def load_team(team_id: str) -> dict:
    document = await mongo.teams().find_one({"_id": to_object_id(team_id)})
    if not document:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No team with that id")
    return document


async def unique_slug(name: str) -> str:
    base = slugify(name)
    slug = base
    suffix = 2
    while await mongo.teams().find_one({"slug": slug}):
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


@router.get("", response_model=list[TeamOut])
async def list_teams(
    _: CurrentUser,
    sport: str | None = Query(default=None),
    q: str | None = Query(default=None),
    member: str | None = Query(default=None, description="Teams a given player belongs to"),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, le=500),
) -> list[TeamOut]:
    query: dict = {}
    if sport:
        query["sport_key"] = sport
    if q:
        query["name"] = {"$regex": re.escape(q), "$options": "i"}
    if member:
        query["member_ids"] = member
    documents = await mongo.teams().find(query).sort("name", 1).skip(skip).to_list(limit)
    return [TeamOut(**serialize(d)) for d in documents]


@router.get("/{team_id}", response_model=TeamOut)
async def get_team(team_id: str, _: CurrentUser) -> TeamOut:
    return TeamOut(**serialize(await load_team(team_id)))


@router.post("", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
async def create_team(payload: TeamCreate, user: CurrentUser) -> TeamOut:
    if not await mongo.sports().find_one({"key": payload.sport_key}):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"No sport called {payload.sport_key}")

    members = list(dict.fromkeys(payload.member_ids))
    document = {
        **payload.model_dump(exclude={"member_ids"}),
        "member_ids": members,
        "slug": await unique_slug(payload.name),
        "created_by": str(user["_id"]),
        "created_at": now(),
    }
    result = await mongo.teams().insert_one(document)
    document["_id"] = result.inserted_id
    return TeamOut(**serialize(document))


@router.patch("/{team_id}", response_model=TeamOut)
async def update_team(team_id: str, payload: TeamUpdate, actor: CurrentUser) -> TeamOut:
    team = await load_team(team_id)
    ensure_owner_or_admin(
        team.get("created_by"),
        actor,
        "You do not have permission to edit this team",
        extra_allowed_ids=(team.get("captain_id"),),
    )
    changes = payload.model_dump(exclude_none=True)
    if not changes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nothing to update")
    if "member_ids" in changes:
        changes["member_ids"] = list(dict.fromkeys(changes["member_ids"]))
    document = await mongo.teams().find_one_and_update(
        {"_id": team["_id"]}, {"$set": changes}, return_document=True
    )
    return TeamOut(**serialize(document))


@router.post("/{team_id}/members/{user_id}", response_model=TeamOut)
async def add_member(team_id: str, user_id: str, actor: CurrentUser) -> TeamOut:
    team = await load_team(team_id)
    ensure_owner_or_admin(
        team.get("created_by"),
        actor,
        "You do not have permission to edit this team",
        extra_allowed_ids=(team.get("captain_id"),),
    )
    if not await mongo.users().find_one({"_id": to_object_id(user_id, "user id")}):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No player with that id")
    document = await mongo.teams().find_one_and_update(
        {"_id": team["_id"]}, {"$addToSet": {"member_ids": user_id}}, return_document=True
    )
    return TeamOut(**serialize(document))


@router.delete("/{team_id}/members/{user_id}", response_model=TeamOut)
async def remove_member(team_id: str, user_id: str, actor: CurrentUser) -> TeamOut:
    team = await load_team(team_id)
    ensure_owner_or_admin(
        team.get("created_by"),
        actor,
        "You do not have permission to edit this team",
        extra_allowed_ids=(team.get("captain_id"),),
    )
    document = await mongo.teams().find_one_and_update(
        {"_id": team["_id"]}, {"$pull": {"member_ids": user_id}}, return_document=True
    )
    return TeamOut(**serialize(document))


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_team(team_id: str, actor: CurrentUser) -> None:
    team = await load_team(team_id)
    ensure_owner_or_admin(
        team.get("created_by"),
        actor,
        "You do not have permission to delete this team",
        extra_allowed_ids=(team.get("captain_id"),),
    )
    await mongo.teams().delete_one({"_id": team["_id"]})
