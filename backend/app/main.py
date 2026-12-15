from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.games import router as games_router
from app.api.history import router as history_router
from app.api.packs import router as packs_router
from app.api.rooms import router as rooms_router
from app.api.ws import router as ws_router
from app.config import Settings, get_settings
from app.db.base import create_engine_and_sessionmaker, init_db
from app.db.seed import seed_builtin_packs
from app.games.bootstrap import register_all_games
from app.services.presence_manager import PresenceManager
from app.services.rate_limiter import IPRateLimiter, enforce_ip_rate_limit
from app.services.room_manager import RoomManager
from app.services.state_store import build_state_store

CSP_HEADER = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com data:; "
    "img-src 'self' data: blob:; "
    "connect-src 'self' ws: wss:; "
    "media-src 'self' blob:; "
    "worker-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "form-action 'self'; "
    "frame-ancestors 'none'"
)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, is_production: bool) -> None:
        super().__init__(app)
        self.is_production = is_production

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = (
            "camera=(self), microphone=(), geolocation=(), payment=(), usb=()"
        )
        response.headers["Content-Security-Policy"] = CSP_HEADER
        if self.is_production:
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response


class BodySizeLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, max_bytes: int) -> None:
        super().__init__(app)
        self.max_bytes = max_bytes

    async def dispatch(self, request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > self.max_bytes:
                    return JSONResponse(
                        status_code=413,
                        content={
                            "detail": {
                                "code": "PAYLOAD_TOO_LARGE",
                                "message_en": "Request body exceeds maximum allowed size.",
                                "message_bn": "অনুরোধের আকার সর্বোচ্চ সীমা ছাড়িয়ে গেছে।",
                            }
                        },
                    )
            except ValueError:
                return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length"})
        if request.method in ("POST", "PUT", "PATCH"):
            body = await request.body()
            if len(body) > self.max_bytes:
                return JSONResponse(
                    status_code=413,
                    content={
                        "detail": {
                            "code": "PAYLOAD_TOO_LARGE",
                            "message_en": "Request body exceeds maximum allowed size.",
                            "message_bn": "অনুরোধের আকার সর্বোচ্চ সীমা ছাড়িয়ে গেছে।",
                        }
                    },
                )
        return await call_next(request)


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    register_all_games()
    settings = custom_settings or get_settings()
    is_prod = settings.environment.lower() == "production"

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine, session_factory = create_engine_and_sessionmaker(settings.database_url)
        await init_db(engine)
        async with session_factory() as session:
            await seed_builtin_packs(session)

        state_store = await build_state_store(settings.redis_url)
        presence_manager = PresenceManager(
            ttl_seconds=settings.presence_ttl_seconds,
            sweep_interval_seconds=settings.presence_sweep_interval_seconds,
            redis_client=getattr(state_store, "_client", None),
        )
        presence_manager.start()
        room_manager = RoomManager(
            settings=settings,
            session_factory=session_factory,
            state_store=state_store,
            presence_manager=presence_manager,
        )

        app.state.settings = settings
        app.state.engine = engine
        app.state.session_factory = session_factory
        app.state.presence_manager = presence_manager
        app.state.room_manager = room_manager
        app.state.ip_rate_limiter = IPRateLimiter()

        if hasattr(app.state, "on_startup_extra"):
            await app.state.on_startup_extra(app)

        try:
            yield
        finally:
            if hasattr(app.state, "room_manager") and app.state.room_manager is not None:
                await app.state.room_manager.shutdown()
            if hasattr(app.state, "presence_manager") and app.state.presence_manager is not None:
                await app.state.presence_manager.shutdown()
            await engine.dispose()

    app = FastAPI(
        title="AddaPlay API",
        description="Real-time multiplayer party games platform for Bangladeshi families & friends",
        version="1.0.0",
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
        lifespan=lifespan,
    )

    app.add_middleware(SecurityHeadersMiddleware, is_production=is_prod)
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=settings.max_http_body_bytes)

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            allow_headers=["Content-Type", "X-Player-Token", "X-Creator-Token"],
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

    @app.get("/api/v1/activity", tags=["activity"])
    async def community_activity(request: Request) -> dict[str, int]:
        enforce_ip_rate_limit(request, "activity_get", rate_per_min=120, burst=40)
        pm: PresenceManager | None = getattr(app.state, "presence_manager", None)
        if pm is None:
            return {"online": 0, "playing_now": 0}
        return await pm.get_counts()

    app.include_router(games_router)
    app.include_router(packs_router)
    app.include_router(rooms_router)
    app.include_router(history_router)
    app.include_router(ws_router)

    # Mount a built React SPA when a production frontend build is included.
    dist_dir: Path = settings.resolved_frontend_dist.resolve()
    index_file = dist_dir / "index.html"
    if dist_dir.is_dir() and index_file.is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        async def serve_spa(full_path: str):
            if (
                full_path.startswith("api/")
                or full_path.startswith("ws/")
                or (is_prod and full_path in ("docs", "redoc", "openapi.json"))
            ):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (dist_dir / full_path).resolve()
            if (
                full_path
                and candidate.is_relative_to(dist_dir)
                and candidate.is_file()
            ):
                return FileResponse(str(candidate))
            return FileResponse(str(index_file), headers={"Cache-Control": "no-cache"})

    return app


app = create_app()
