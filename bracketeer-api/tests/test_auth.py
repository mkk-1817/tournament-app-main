from app.models.common import Role, serialize
from app.models.user import UserOut
from app.core.security import create_access_token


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


def test_tournament_config_team_size():
    from app.models.tournament import TournamentConfig

    config = TournamentConfig(team_size=5)
    assert config.team_size == 5

    default_config = TournamentConfig()
    assert default_config.team_size is None

