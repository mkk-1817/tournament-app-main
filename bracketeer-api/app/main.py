from contextlib import asynccontextmanager

from bson.errors import InvalidId
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.router import api_router
from app.core.config import settings
from app.core.limiter import limiter
from app.db.mongo import close_client, ensure_indexes, get_db
from app.services.fixtures import FORMAT_LABELS


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.validate_security()
    await ensure_indexes()
    yield
    await close_client()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Bracketeer runs tournaments for any sport: teams, players, fixtures, scores and tables.",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.exception_handler(InvalidId)
async def invalid_id_exception_handler(request: Request, exc: InvalidId):
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"detail": "Invalid ObjectId identifier provided"},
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
