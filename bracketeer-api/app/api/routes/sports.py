from fastapi import APIRouter, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.core.deps import Admin
from app.db import mongo
from app.models.common import serialize
from app.models.sport import SportCreate, SportOut

router = APIRouter(prefix="/sports", tags=["sports"])


@router.get("", response_model=list[SportOut])
async def list_sports() -> list[SportOut]:
    documents = await mongo.sports().find({}).sort("name", 1).to_list(200)
    return [SportOut(**serialize(d)) for d in documents]


@router.get("/{key}", response_model=SportOut)
async def get_sport(key: str) -> SportOut:
    document = await mongo.sports().find_one({"key": key})
    if not document:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No sport called {key}")
    return SportOut(**serialize(document))


@router.post("", response_model=SportOut, status_code=status.HTTP_201_CREATED)
async def create_sport(payload: SportCreate, _: Admin) -> SportOut:
    document = payload.model_dump()
    try:
        result = await mongo.sports().insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "That sport key is taken") from exc
    document["_id"] = result.inserted_id
    return SportOut(**serialize(document))


@router.put("/{key}", response_model=SportOut)
async def upsert_sport(key: str, payload: SportCreate, _: Admin) -> SportOut:
    document = payload.model_dump()
    document["key"] = key
    updated = await mongo.sports().find_one_and_update(
        {"key": key}, {"$set": document}, upsert=True, return_document=True
    )
    return SportOut(**serialize(updated))
