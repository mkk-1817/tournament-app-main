"""End-to-end FastAPI route tests with an in-memory MongoDB stand-in."""
from __future__ import annotations

import copy
import re
import sys
from pathlib import Path

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError
from starlette.websockets import WebSocketDisconnect

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.security import hash_password  # noqa: E402
from app.db import mongo  # noqa: E402
from app.main import app  # noqa: E402


def _get_nested(doc: dict, key: str):
    cur = doc
    for part in key.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(part)
    return cur


def _matches_query(doc: dict, query: dict) -> bool:
    for key, condition in query.items():
        if key == "$or":
            if not any(_matches_query(doc, branch) for branch in condition):
                return False
            continue
        value = _get_nested(doc, key)
        if isinstance(condition, dict):
            for op, target in condition.items():
                if op == "$in":
                    if isinstance(value, list):
                        if not any(v in target for v in value):
                            return False
                    elif value not in target:
                        return False
                elif op == "$ne":
                    if value == target:
                        return False
                elif op == "$regex":
                    flags = re.IGNORECASE if "i" in condition.get("$options", "") else 0
                    if not isinstance(value, str) or not re.search(target, value, flags):
                        return False
                elif op == "$options":
                    continue
        else:
            if isinstance(value, list):
                if condition not in value:
                    return False
            elif value != condition:
                return False
    return True


class FakeCursor:
    def __init__(self, docs: list[dict]):
        self._docs = docs

    def sort(self, spec, direction=1):
        keys = spec if isinstance(spec, list) else [(spec, direction)]
        docs = list(self._docs)
        for field, order in reversed(keys):
            docs.sort(key=lambda d: (d.get(field) is None, d.get(field) or ""), reverse=(order == -1))
        self._docs = docs
        return self

    def skip(self, n: int):
        self._docs = self._docs[n:]
        return self

    async def to_list(self, limit: int):
        return [copy.deepcopy(d) for d in self._docs[:limit]]

    def __aiter__(self):
        self._iter = iter(copy.deepcopy(self._docs))
        return self

    async def __anext__(self):
        try:
            return next(self._iter)
        except StopIteration as exc:
            raise StopAsyncIteration from exc


class FakeCollection:
    def __init__(self, unique_fields: tuple[str, ...] = ()):
        self.docs: dict[ObjectId, dict] = {}
        self.unique_fields = unique_fields

    async def find_one(self, query: dict, projection: dict | None = None):
        for doc in self.docs.values():
            if _matches_query(doc, query):
                return copy.deepcopy(doc)
        return None

    def find(self, query: dict):
        return FakeCursor([d for d in self.docs.values() if _matches_query(d, query)])

    async def count_documents(self, query: dict) -> int:
        return sum(1 for d in self.docs.values() if _matches_query(d, query))

    async def insert_one(self, document: dict):
        doc = copy.deepcopy(document)
        doc.setdefault("_id", ObjectId())
        for field in self.unique_fields:
            if doc.get(field) is not None and any(d.get(field) == doc[field] for d in self.docs.values()):
                raise DuplicateKeyError(f"Duplicate {field}")
        self.docs[doc["_id"]] = doc

        class Result:
            inserted_id = doc["_id"]

        return Result()

    async def insert_many(self, documents: list[dict]):
        for doc in documents:
            await self.insert_one(doc)

    async def update_one(self, query: dict, update: dict):
        for doc in self.docs.values():
            if _matches_query(doc, query):
                self._apply_update(doc, update)
                return

    async def update_many(self, query: dict, update: dict):
        for doc in self.docs.values():
            if _matches_query(doc, query):
                self._apply_update(doc, update)

    async def find_one_and_update(self, query: dict, update: dict, upsert: bool = False, return_document: bool = False):
        for doc in self.docs.values():
            if _matches_query(doc, query):
                self._apply_update(doc, update)
                return copy.deepcopy(doc) if return_document else None
        if upsert:
            new_doc = copy.deepcopy(query)
            self._apply_update(new_doc, update)
            res = await self.insert_one(new_doc)
            return copy.deepcopy(self.docs[res.inserted_id])
        return None

    async def delete_one(self, query: dict):
        for oid, doc in list(self.docs.items()):
            if _matches_query(doc, query):
                del self.docs[oid]
                return

    async def delete_many(self, query: dict):
        deleted = 0
        for oid, doc in list(self.docs.items()):
            if _matches_query(doc, query):
                del self.docs[oid]
                deleted += 1

        class Result:
            deleted_count = deleted

        return Result()

    @staticmethod
    def _apply_update(doc: dict, update: dict):
        if "$set" in update:
            for key, value in update["$set"].items():
                doc[key] = copy.deepcopy(value)
        if "$addToSet" in update:
            for key, value in update["$addToSet"].items():
                lst = doc.setdefault(key, [])
                if value not in lst:
                    lst.append(value)
        if "$pull" in update:
            for key, value in update["$pull"].items():
                if isinstance(doc.get(key), list):
                    doc[key] = [x for x in doc[key] if x != value]


@pytest.fixture
def fake_db(monkeypatch):
    collections = {
        "users": FakeCollection(("email", "handle")),
        "sports": FakeCollection(("key",)),
        "teams": FakeCollection(("slug",)),
        "tournaments": FakeCollection(("slug",)),
        "matches": FakeCollection(),
    }
    collections["sports"].docs[ObjectId()] = {
        "_id": ObjectId(),
        "key": "football",
        "name": "Football",
        "team_size": 5,
        "default_format": "single_elimination",
        "scoring": {
            "unit": "goals",
            "mode": "single",
            "allow_draw": True,
            "points_win": 3,
            "points_draw": 1,
            "points_loss": 0,
            "tiebreakers": ["points", "diff", "scored", "wins"],
        },
    }
    collections["users"].docs[ObjectId()] = {
        "_id": ObjectId(),
        "name": "Admin",
        "email": "admin@bracketeer.app",
        "handle": "admin",
        "role": "admin",
        "password_hash": hash_password("adminpass123"),
        "avatar_color": "#2A3AE0",
    }

    monkeypatch.setattr(mongo, "users", lambda: collections["users"])
    monkeypatch.setattr(mongo, "sports", lambda: collections["sports"])
    monkeypatch.setattr(mongo, "teams", lambda: collections["teams"])
    monkeypatch.setattr(mongo, "tournaments", lambda: collections["tournaments"])
    monkeypatch.setattr(mongo, "matches", lambda: collections["matches"])
    return collections


def _register(client: TestClient, name: str, email: str, role: str) -> dict:
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": name, "email": email, "password": "password123", "role": role},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_register_rejects_admin_escalation(fake_db):
    client = TestClient(app)
    resp = client.post(
        "/api/v1/auth/register",
        json={"name": "Eve", "email": "eve@example.com", "password": "password123", "role": "admin"},
    )
    assert resp.status_code == 422


def test_rbac_and_ownership_enforced(fake_db):
    client = TestClient(app)
    org_a = _register(client, "Org A", "orga@example.com", "organizer")
    org_b = _register(client, "Org B", "orgb@example.com", "organizer")
    player = _register(client, "Player", "player@example.com", "player")

    # Player cannot create tournaments
    resp = client.post(
        "/api/v1/tournaments",
        headers={"Authorization": f"Bearer {player['access_token']}"},
        json={
            "name": "Unauthorized Cup",
            "sport_key": "football",
            "format": "single_elimination",
            "participants": [{"name": "A"}, {"name": "B"}],
        },
    )
    assert resp.status_code == 403

    # Organizer A creates a tournament
    created = client.post(
        "/api/v1/tournaments",
        headers={"Authorization": f"Bearer {org_a['access_token']}"},
        json={
            "name": "Org A Cup",
            "sport_key": "football",
            "format": "single_elimination",
            "participants": [{"name": "Team One"}, {"name": "Team Two"}],
        },
    )
    assert created.status_code == 201, created.text
    tid = created.json()["id"]
    assert created.json()["participants"][0]["pid"]

    # Organizer B cannot mutate or delete Org A's tournament
    assert (
        client.post(
            f"/api/v1/tournaments/{tid}/fixtures",
            headers={"Authorization": f"Bearer {org_b['access_token']}"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/tournaments/{tid}",
            headers={"Authorization": f"Bearer {org_b['access_token']}"},
        ).status_code
        == 403
    )

    # Organizer A draws fixtures and cannot submit a draw in knockout
    fixtures = client.post(
        f"/api/v1/tournaments/{tid}/fixtures",
        headers={"Authorization": f"Bearer {org_a['access_token']}"},
    )
    assert fixtures.status_code == 201
    mid = fixtures.json()[0]["id"]

    bad_draw = client.post(
        f"/api/v1/matches/{mid}/score",
        headers={"Authorization": f"Bearer {org_a['access_token']}"},
        json={"home_score": 1, "away_score": 1},
    )
    assert bad_draw.status_code == 400
    assert "knockout" in bad_draw.json()["detail"].lower()

    ok_score = client.post(
        f"/api/v1/matches/{mid}/score",
        headers={"Authorization": f"Bearer {org_a['access_token']}"},
        json={"home_score": 2, "away_score": 1},
    )
    assert ok_score.status_code == 200
    assert ok_score.json()["status"] == "completed"


def test_regex_search_is_escaped(fake_db):
    client = TestClient(app)
    org = _register(client, "Org", "org@example.com", "organizer")
    client.post(
        "/api/v1/tournaments",
        headers={"Authorization": f"Bearer {org['access_token']}"},
        json={"name": "Normal Cup", "sport_key": "football", "format": "round_robin", "participants": []},
    )
    # Unescaped regex '[' would raise re.error without re.escape
    resp = client.get("/api/v1/tournaments?q=[unclosed")
    assert resp.status_code == 200
    assert resp.json() == []


def test_websocket_rejects_unknown_tournament_or_bad_token(fake_db):
    client = TestClient(app)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/v1/ws/tournaments/does-not-exist"):
            pass

    org = _register(client, "WS Org", "wsorg@example.com", "organizer")
    created = client.post(
        "/api/v1/tournaments",
        headers={"Authorization": f"Bearer {org['access_token']}"},
        json={"name": "WS Cup", "sport_key": "football", "format": "round_robin", "participants": []},
    )
    tid = created.json()["id"]

    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/api/v1/ws/tournaments/{tid}?token=invalid.jwt.token"):
            pass

    with client.websocket_connect(f"/api/v1/ws/tournaments/{tid}") as ws:
        ws.send_text("ping")
        assert ws.receive_json() == {"event": "pong"}
