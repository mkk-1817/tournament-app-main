import re

from fastapi import APIRouter, HTTPException, Query, status

from app.core.deps import Admin, CurrentUser
from app.db import mongo
from app.models.common import serialize, to_object_id
from app.models.user import UserOut, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut])
async def list_users(
    _: CurrentUser,
    q: str | None = Query(default=None, description="Match on name, handle or email"),
    limit: int = Query(default=100, le=500),
) -> list[UserOut]:
    query: dict = {}
    if q:
        escaped = re.escape(q)
        query["$or"] = [
            {"name": {"$regex": escaped, "$options": "i"}},
            {"handle": {"$regex": escaped, "$options": "i"}},
            {"email": {"$regex": escaped, "$options": "i"}},
        ]
    documents = await mongo.users().find(query).sort("name", 1).to_list(limit)
    return [UserOut(**serialize(d)) for d in documents]


@router.get("/{user_id}", response_model=UserOut)
async def get_user(user_id: str, _: CurrentUser) -> UserOut:
    document = await mongo.users().find_one({"_id": to_object_id(user_id)})
    if not document:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No player with that id")
    return UserOut(**serialize(document))


@router.patch("/{user_id}", response_model=UserOut)
async def update_user(user_id: str, payload: UserUpdate, actor: CurrentUser) -> UserOut:
    target = to_object_id(user_id)
    if str(actor["_id"]) != user_id and actor.get("role") != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only edit your own profile")

    changes = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if "role" in changes and actor.get("role") != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only an admin can change roles")
    if not changes:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nothing to update")

    document = await mongo.users().find_one_and_update(
        {"_id": target}, {"$set": changes}, return_document=True
    )
    if not document:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No player with that id")
    return UserOut(**serialize(document))


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: str, _: Admin) -> None:
    await mongo.users().delete_one({"_id": to_object_id(user_id)})
