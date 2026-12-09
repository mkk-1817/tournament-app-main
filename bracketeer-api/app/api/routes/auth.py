from fastapi import APIRouter, HTTPException, Request, status
from pymongo.errors import DuplicateKeyError

from app.core.deps import CurrentUser
from app.core.limiter import limiter
from app.core.security import create_access_token, hash_password, verify_password
from app.db import mongo
from app.models.common import Role, now, serialize
from app.models.user import LoginRequest, TokenResponse, UserCreate, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

PALETTE = ["#2A3AE0", "#0FA3A3", "#E2444A", "#F2A03D", "#7A4BE0", "#1F9254"]


def avatar_color(seed: str) -> str:
    return PALETTE[sum(ord(c) for c in seed) % len(PALETTE)]


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
async def register(request: Request, payload: UserCreate) -> TokenResponse:
    role = payload.role.value if isinstance(payload.role, Role) else str(payload.role)
    if role not in {Role.organizer.value, Role.player.value}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Self-registration is limited to player or organizer roles")

    document = {
        "name": payload.name.strip(),
        "email": payload.email.lower(),
        "handle": (payload.handle or payload.email.split("@")[0]).lower(),
        "role": role,
        "password_hash": hash_password(payload.password),
        "avatar_color": avatar_color(payload.email),
        "created_at": now(),
    }
    try:
        result = await mongo.users().insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "That email or handle is already registered") from exc

    document["_id"] = result.inserted_id
    user = UserOut(**serialize(document))
    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    return TokenResponse(access_token=create_access_token(user.id, role_str), user=user)


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login(request: Request, payload: LoginRequest) -> TokenResponse:
    document = await mongo.users().find_one({"email": payload.email.lower()})
    if not document or not verify_password(payload.password, document.get("password_hash", "")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "That email and password do not match")
    user = UserOut(**serialize(document))
    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    return TokenResponse(access_token=create_access_token(user.id, role_str), user=user)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> UserOut:
    return UserOut(**serialize(user))
