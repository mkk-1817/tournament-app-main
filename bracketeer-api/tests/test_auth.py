import sys
from pathlib import Path

import pytest
from bson import ObjectId
from fastapi import HTTPException
from pydantic import ValidationError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.deps import ensure_owner_or_admin
from app.core.security import create_access_token, decode_access_token, hash_password, verify_password
from app.models.common import Role, serialize
from app.models.user import UserCreate, UserOut


def test_user_out_role_handling():
    doc = {
        "_id": "60d5ec49f1d2c20015f8e000",
        "name": "Test User",
        "email": "test@example.com",
        "role": "player",
        "avatar_color": "#2A3AE0",
    }
    user = UserOut(**serialize(doc))
    role_str = user.role.value if hasattr(user.role, "value") else str(user.role)
    token = create_access_token(user.id, role_str)
    assert isinstance(token, str)
    assert role_str == "player"
    decoded = decode_access_token(token)
    assert decoded["sub"] == user.id


def test_user_create_rejects_admin_self_registration():
    with pytest.raises(ValidationError):
        UserCreate(
            name="Escalator",
            email="escalator@example.com",
            password="password123",
            role="admin",
        )


def test_password_hashing_round_trip():
    hashed = hash_password("supersecret99")
    assert verify_password("supersecret99", hashed)
    assert not verify_password("wrongpass", hashed)


def test_ensure_owner_or_admin():
    owner_id = str(ObjectId())
    other_id = str(ObjectId())
    ensure_owner_or_admin(owner_id, {"_id": ObjectId(owner_id), "role": Role.organizer.value})
    ensure_owner_or_admin(owner_id, {"_id": ObjectId(other_id), "role": Role.admin.value})
    with pytest.raises(HTTPException) as exc:
        ensure_owner_or_admin(owner_id, {"_id": ObjectId(other_id), "role": Role.organizer.value})
    assert exc.value.status_code == 403


def test_tournament_config_team_size():
    from app.models.tournament import TournamentConfig

    config = TournamentConfig(team_size=5)
    assert config.team_size == 5

    default_config = TournamentConfig()
    assert default_config.team_size is None

