from fastapi import APIRouter

from app.api.routes import auth, matches, sports, teams, tournaments, users, ws

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(teams.router)
api_router.include_router(sports.router)
api_router.include_router(tournaments.router)
api_router.include_router(matches.router)
api_router.include_router(ws.router)
