from typing import Annotated

import jwt
from bson import ObjectId
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import decode_access_token
from app.db import mongo
from app.models.common import Role

bearer = HTTPBearer(auto_error=False)


async def current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> dict:
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in to continue")
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session expired, sign in again") from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "That token is not valid") from exc

    sub = payload.get("sub")
    if not sub or not ObjectId.is_valid(sub):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "That token is not valid")

    user = await mongo.users().find_one({"_id": ObjectId(sub)})
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "That account no longer exists")
    return user


def ensure_owner_or_admin(
    owner_id: str | None,
    actor: dict,
    message: str = "You do not have permission to modify this resource",
    extra_allowed_ids: tuple[str | None, ...] = (),
) -> None:
    """Allow admins, or the resource owner (plus any legacy unowned records where owner_id is None)."""
    if actor.get("role") == Role.admin.value:
        return
    actor_id = str(actor["_id"])
    if owner_id is None or owner_id == actor_id or actor_id in extra_allowed_ids:
        return
    raise HTTPException(status.HTTP_403_FORBIDDEN, message)


async def require_organizer(user: Annotated[dict, Depends(current_user)]) -> dict:
    if user.get("role") not in {Role.admin.value, Role.organizer.value}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Organizer access is needed for this")
    return user


async def require_admin(user: Annotated[dict, Depends(current_user)]) -> dict:
    if user.get("role") != Role.admin.value:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin access is needed for this")
    return user


CurrentUser = Annotated[dict, Depends(current_user)]
Organizer = Annotated[dict, Depends(require_organizer)]
Admin = Annotated[dict, Depends(require_admin)]
