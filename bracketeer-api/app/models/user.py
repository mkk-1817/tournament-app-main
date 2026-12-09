from typing import Literal

from pydantic import EmailStr, Field

from app.models.common import ApiModel, Role


class UserCreate(ApiModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    handle: str | None = Field(default=None, max_length=30)
    role: Literal["organizer", "player"] = "player"


class UserUpdate(ApiModel):
    name: str | None = None
    handle: str | None = None
    role: Role | None = None
    avatar_color: str | None = None


class UserOut(ApiModel):
    id: str
    name: str
    email: EmailStr
    handle: str | None = None
    role: Role
    avatar_color: str | None = None


class LoginRequest(ApiModel):
    email: EmailStr
    password: str


class TokenResponse(ApiModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
