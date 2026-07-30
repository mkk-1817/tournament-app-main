"""Mongo connection handling plus collection accessors and index setup."""
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.core.config import settings

_client: AsyncIOMotorClient | None = None


def get_client() -> AsyncIOMotorClient:
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(settings.mongodb_uri, uuidRepresentation="standard")
    return _client


def get_db() -> AsyncIOMotorDatabase:
    return get_client()[settings.mongodb_db]


async def close_client() -> None:
    global _client
    if _client is not None:
        _client.close()
        _client = None


def users():
    return get_db()["users"]


def teams():
    return get_db()["teams"]


def sports():
    return get_db()["sports"]


def tournaments():
    return get_db()["tournaments"]


def matches():
    return get_db()["matches"]


INDEXES: dict[str, list[tuple]] = {
    "users": [
        ([("email", 1)], {"unique": True}),
        ([("handle", 1)], {"unique": True, "sparse": True}),
    ],
    "sports": [([("key", 1)], {"unique": True})],
    "teams": [
        ([("slug", 1)], {"unique": True}),
        ([("sport_key", 1)], {}),
        ([("member_ids", 1)], {}),
    ],
    "tournaments": [
        ([("slug", 1)], {"unique": True}),
        ([("sport_key", 1), ("status", 1)], {}),
        ([("created_by", 1)], {}),
    ],
    "matches": [
        ([("tournament_id", 1), ("stage", 1), ("round", 1), ("slot", 1)], {}),
        ([("tournament_id", 1), ("status", 1)], {}),
        ([("scheduled_at", 1)], {}),
    ],
}


async def ensure_indexes() -> None:
    db = get_db()
    for collection, specs in INDEXES.items():
        for keys, options in specs:
            await db[collection].create_index(keys, **options)
