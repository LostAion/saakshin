import logging
import os
import secrets
from pathlib import Path
from typing import List

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

logger = logging.getLogger("saakshin.config")

ENV = os.getenv("SAAKSHIN_ENV", "development").strip().lower()
IS_PRODUCTION = ENV == "production"

DATA_DIR = Path(os.getenv("SAAKSHIN_DATA_DIR", str(BASE_DIR))).expanduser().resolve()
DB_PATH = Path(os.getenv("SAAKSHIN_DB_PATH", str(DATA_DIR / "saakshin.db"))).expanduser().resolve()
STATIC_DIR = BASE_DIR / "static"
ASSETS_DIR = STATIC_DIR / "assets"
UPLOADS_DIR = Path(os.getenv("SAAKSHIN_UPLOADS_DIR", str(DATA_DIR / "uploads"))).expanduser().resolve()
AUDIO_UPLOADS_DIR = UPLOADS_DIR / "audio"


def _load_secret_key() -> str:
    env_key = os.getenv("SAAKSHIN_SECRET_KEY", "").strip()
    if env_key:
        return env_key

    secret_file = DATA_DIR / ".secret_key"
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if secret_file.exists():
            stored = secret_file.read_text(encoding="utf-8").strip()
            if len(stored) >= 32:
                return stored
        generated = secrets.token_urlsafe(48)
        secret_file.write_text(generated, encoding="utf-8")
        try:
            os.chmod(secret_file, 0o600)
        except OSError:
            pass
        if IS_PRODUCTION:
            logger.warning(
                "SAAKSHIN_SECRET_KEY is not set; generated and persisted key at %s. "
                "Set SAAKSHIN_SECRET_KEY in production for multi-instance deployments.",
                secret_file,
            )
        return generated
    except OSError:
        logger.warning("Could not persist .secret_key; using ephemeral key for this process.")
        return secrets.token_urlsafe(48)


SECRET_KEY = _load_secret_key()
SESSION_COOKIE_NAME = "saakshin_session"
TOKEN_TTL_SECONDS = int(os.getenv("SAAKSHIN_TOKEN_TTL_SECONDS", str(60 * 60 * 24 * 7)))

MAX_PHOTO_BYTES = int(os.getenv("SAAKSHIN_MAX_PHOTO_BYTES", str(10 * 1024 * 1024)))
MAX_AUDIO_BYTES = int(os.getenv("SAAKSHIN_MAX_AUDIO_BYTES", str(20 * 1024 * 1024)))

ALLOW_DEMO_RESET = os.getenv("SAAKSHIN_ALLOW_DEMO_RESET", "true").strip().lower() in (
    "1",
    "true",
    "yes",
)
SEED_DEMO = os.getenv("SAAKSHIN_SEED_DEMO", "true").strip().lower() in (
    "1",
    "true",
    "yes",
)


def get_cors_origins() -> List[str]:
    raw = os.getenv("CORS_ORIGINS", "").strip()
    if raw:
        return [o.strip() for o in raw.split(",") if o.strip()]
    if IS_PRODUCTION:
        return []
    return [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]
