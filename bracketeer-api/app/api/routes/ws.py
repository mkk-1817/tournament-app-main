import logging

import jwt
from bson import ObjectId
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect, status

from app.core.security import decode_access_token
from app.db import mongo

logger = logging.getLogger("bracketeer.ws")
router = APIRouter(tags=["websockets"])


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: dict[str, set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, tournament_id: str) -> None:
        await websocket.accept()
        if tournament_id not in self.active_connections:
            self.active_connections[tournament_id] = set()
        self.active_connections[tournament_id].add(websocket)
        logger.info(f"WebSocket connected for tournament {tournament_id}")

    def disconnect(self, websocket: WebSocket, tournament_id: str) -> None:
        if tournament_id in self.active_connections:
            self.active_connections[tournament_id].discard(websocket)
            if not self.active_connections[tournament_id]:
                del self.active_connections[tournament_id]
        logger.info(f"WebSocket disconnected for tournament {tournament_id}")

    async def broadcast(self, tournament_id: str, data: dict) -> None:
        if tournament_id not in self.active_connections:
            return
        dead_sockets = set()
        for websocket in self.active_connections[tournament_id]:
            try:
                await websocket.send_json(data)
            except Exception:
                dead_sockets.add(websocket)

        for dead in dead_sockets:
            self.disconnect(dead, tournament_id)


ws_manager = ConnectionManager()


@router.websocket("/ws/tournaments/{tournament_id}")
async def websocket_tournament_endpoint(
    websocket: WebSocket,
    tournament_id: str,
    token: str | None = Query(default=None),
) -> None:
    if token:
        try:
            decode_access_token(token)
        except jwt.PyJWTError:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

    query = {"_id": ObjectId(tournament_id)} if ObjectId.is_valid(tournament_id) else {"slug": tournament_id}
    tournament = await mongo.tournaments().find_one(query, {"_id": 1})
    if not tournament:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    canonical_id = str(tournament["_id"])
    await ws_manager.connect(websocket, canonical_id)
    try:
        while True:
            # Keep connection open and receive optional ping messages
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, canonical_id)
    except Exception:
        ws_manager.disconnect(websocket, canonical_id)
