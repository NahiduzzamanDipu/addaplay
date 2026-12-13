from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.games import router as games_router
from app.api.history import router as history_router
from app.api.packs import router as packs_router
from app.api.rooms import router as rooms_router
from app.api.ws import router as ws_router
from app.config import Settings, get_settings
from app.db.base import create_engine_and_sessionmaker, init_db
from app.db.seed import seed_builtin_packs
from app.games.bootstrap import register_all_games
from app.services.room_manager import RoomManager
from app.services.state_store import build_state_store


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    register_all_games()
    settings = custom_settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine, session_factory = create_engine_and_sessionmaker(settings.database_url)
        await init_db(engine)
        async with session_factory() as session:
            await seed_builtin_packs(session)

        state_store = await build_state_store(settings.redis_url)
        room_manager = RoomManager(
            settings=settings,
            session_factory=session_factory,
            state_store=state_store,
        )

        app.state.settings = settings
        app.state.engine = engine
        app.state.session_factory = session_factory
        app.state.room_manager = room_manager

        if hasattr(app.state, "on_startup_extra"):
            await app.state.on_startup_extra(app)

        try:
            yield
        finally:
            if hasattr(app.state, "room_manager") and app.state.room_manager is not None:
                await app.state.room_manager.shutdown()
            await engine.dispose()

    app = FastAPI(
        title="AddaPlay API",
        description="Real-time multiplayer party games platform for Bangladeshi families & friends",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/v1/health", tags=["health"])
    async def health() -> dict:
        store_kind = "memory"
        if hasattr(app.state, "room_manager") and app.state.room_manager is not None:
            store_kind = app.state.room_manager.state_store.kind
        return {
            "status": "ok",
            "app": settings.app_name,
            "environment": settings.environment,
            "state_store": store_kind,
        }

    app.include_router(games_router)
    app.include_router(packs_router)
    app.include_router(rooms_router)
    app.include_router(history_router)
    app.include_router(ws_router)

    # Mount built React SPA if present (used in production / single-service Render hosting)
    dist_dir: Path = settings.resolved_frontend_dist
    index_file = dist_dir / "index.html"
    if dist_dir.is_dir() and index_file.is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path.startswith("ws/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (dist_dir / full_path).resolve()
            if (
                full_path
                and str(candidate).startswith(str(dist_dir))
                and candidate.is_file()
            ):
                return FileResponse(str(candidate))
            return FileResponse(str(index_file))

    return app


app = create_app()
