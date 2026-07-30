from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.db.mongo import close_client, ensure_indexes, get_db
from app.services.fixtures import FORMAT_LABELS


@asynccontextmanager
async def lifespan(_: FastAPI):
    await ensure_indexes()
    yield
    await close_client()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Bracketeer runs tournaments for any sport: teams, players, fixtures, scores and tables.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/health", tags=["meta"])
async def health() -> dict:
    try:
        await get_db().command("ping")
        database = "up"
    except Exception:  # noqa: BLE001 - health check reports rather than raises
        database = "down"
    return {"status": "ok", "database": database}


@app.get("/api/v1/formats", tags=["meta"])
async def formats() -> list[dict]:
    return [{"key": key, "label": label} for key, label in FORMAT_LABELS.items()]
