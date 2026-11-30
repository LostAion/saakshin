import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Dict

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

import config
import database
from routers import auth, inspections, manager, plots
from services.sarvam_client import is_sarvam_configured
from services.security import get_current_user

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("saakshin.app")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    config.STATIC_DIR.mkdir(parents=True, exist_ok=True)
    config.UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    config.AUDIO_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    database.init_and_seed()
    logger.info("Saakshin initialized (env=%s, db=%s)", config.ENV, database.DB_PATH)
    yield


app = FastAPI(
    title="Saakshin Export Traceability API",
    version="0.2.0",
    description="Modular FastAPI backend + Vite/React PWA for offline-first field inspection and MRL compliance.",
    lifespan=lifespan,
    docs_url=None if config.IS_PRODUCTION else "/docs",
    redoc_url=None if config.IS_PRODUCTION else "/redoc",
)

cors_origins = config.get_cors_origins()
if cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy",
        "camera=(self), microphone=(self), geolocation=(self)",
    )
    if request.url.path.startswith("/assets/"):
        response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


app.include_router(auth.router)
app.include_router(plots.router)
app.include_router(plots.public_router)
app.include_router(inspections.router)
app.include_router(manager.router)

config.STATIC_DIR.mkdir(parents=True, exist_ok=True)
config.UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/static", StaticFiles(directory=config.STATIC_DIR), name="static")
if config.ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=config.ASSETS_DIR), name="assets")


@app.get("/uploads/{file_path:path}")
def serve_upload(file_path: str, _user: Dict = Depends(get_current_user)):
    uploads_root = config.UPLOADS_DIR.resolve()
    target = (uploads_root / file_path).resolve()
    try:
        target.relative_to(uploads_root)
    except ValueError:
        raise HTTPException(status_code=403, detail="Invalid upload path")
    if not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(target, headers={"Cache-Control": "private, max-age=86400"})


@app.get("/health")
def health_check():
    db_ok = database.check_db_health()
    status_code = 200 if db_ok else 503
    return JSONResponse(
        status_code=status_code,
        content={
            "status": "ok" if db_ok else "degraded",
            "service": "saakshin",
            "version": "0.2.0",
            "db": "ok" if db_ok else "error",
            "stt_mode": "sarvam" if is_sarvam_configured() else "deterministic",
        },
    )


@app.get("/manifest.json")
def serve_manifest():
    return FileResponse(
        config.STATIC_DIR / "manifest.json",
        media_type="application/manifest+json",
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/sw.js")
def serve_sw():
    return FileResponse(
        config.STATIC_DIR / "sw.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/icon.svg")
def serve_icon():
    return FileResponse(
        config.STATIC_DIR / "icon.svg",
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@app.get("/")
@app.get("/index.html")
def serve_pwa():
    index_path = config.STATIC_DIR / "index.html"
    if not index_path.exists():
        return JSONResponse(status_code=503, content={"detail": "Frontend bundle not built"})
    return FileResponse(index_path, headers={"Cache-Control": "no-cache"})
