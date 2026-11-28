import uuid
from pathlib import Path
from typing import Dict, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

import config
import database
from schemas import (
    InspectionCreate,
    InspectionRecord,
    InspectionStructured,
    TextInspectRequest,
    VoiceCorrectRequest,
)
from services.risk_engine import apply_voice_correction, parse_transcript
from services.sarvam_client import transcribe_audio_with_fallback
from services.security import get_current_user

router = APIRouter(prefix="/api", tags=["inspections"])

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_AUDIO_EXTS = {".webm", ".wav", ".m4a", ".mp4", ".ogg", ".mp3", ".aac"}


async def _read_upload_limited(upload: UploadFile, max_bytes: int) -> bytes:
    chunks = []
    total = 0
    while True:
        chunk = await upload.read(1024 * 64)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Uploaded file exceeds maximum allowed size ({max_bytes // (1024 * 1024)} MB).",
            )
        chunks.append(chunk)
    data = b"".join(chunks)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    return data


def _detect_image_ext(data: bytes) -> Optional[str]:
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


@router.post("/upload/photo")
async def upload_photo(
    file: UploadFile = File(...),
    _user: Dict = Depends(get_current_user),
):
    data = await _read_upload_limited(file, config.MAX_PHOTO_BYTES)
    detected_ext = _detect_image_ext(data)
    if not detected_ext:
        raise HTTPException(
            status_code=400,
            detail="Invalid image file. Only JPEG, PNG, and WebP images are supported.",
        )

    config.UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"crop_{uuid.uuid4().hex[:10]}{detected_ext}"
    dest = config.UPLOADS_DIR / filename
    dest.write_bytes(data)
    return {"filename": filename, "url": f"/uploads/{filename}"}


@router.post("/inspect/audio", response_model=InspectionStructured)
async def inspect_audio(
    file: UploadFile = File(...),
    language: str = Form("English"),
    plot_id: Optional[str] = Form(None),
    _user: Dict = Depends(get_current_user),
):
    audio_bytes = await _read_upload_limited(file, config.MAX_AUDIO_BYTES)
    raw_ext = Path(file.filename or "inspection.webm").suffix.lower()
    content_type = (file.content_type or "").lower()
    if raw_ext not in ALLOWED_AUDIO_EXTS:
        if "mp4" in content_type or "m4a" in content_type:
            raw_ext = ".m4a"
        elif "ogg" in content_type:
            raw_ext = ".ogg"
        elif "wav" in content_type:
            raw_ext = ".wav"
        elif "mpeg" in content_type or "mp3" in content_type:
            raw_ext = ".mp3"
        else:
            raw_ext = ".webm"

    if content_type and not (
        content_type.startswith("audio/")
        or content_type == "video/webm"
        or content_type == "application/octet-stream"
    ):
        raise HTTPException(status_code=400, detail="Unsupported audio content type.")

    config.AUDIO_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    audio_filename = f"insp_{uuid.uuid4().hex[:12]}{raw_ext}"
    audio_dest = config.AUDIO_UPLOADS_DIR / audio_filename
    audio_dest.write_bytes(audio_bytes)
    audio_url = f"/uploads/audio/{audio_filename}"

    transcript, provider = await transcribe_audio_with_fallback(
        audio_bytes=audio_bytes,
        filename=audio_filename,
        content_type=file.content_type,
        language=language,
        plot_id=plot_id,
    )
    if provider == "sarvam/empty":
        raise HTTPException(
            status_code=422,
            detail="No speech detected in recording. Please speak clearly closer to the mic.",
        )
    return parse_transcript(
        text=transcript,
        language=language,
        plot_id_hint=plot_id,
        stt_provider=provider,
        audio_url=audio_url,
    )


@router.post("/inspect/text", response_model=InspectionStructured)
def inspect_text(
    payload: TextInspectRequest,
    _user: Dict = Depends(get_current_user),
):
    return parse_transcript(
        text=payload.text,
        language=payload.language,
        plot_id_hint=payload.plot_id,
        stt_provider="text-simulation",
    )


@router.post("/inspect/correct")
def correct_inspection(
    payload: VoiceCorrectRequest,
    _user: Dict = Depends(get_current_user),
):
    return apply_voice_correction(
        current_inspection=payload.current_inspection,
        correction_text=payload.correction_text,
        language=payload.language,
    )


@router.post("/inspections", response_model=InspectionRecord)
def create_inspection(
    payload: InspectionCreate,
    user: Dict = Depends(get_current_user),
):
    return database.add_inspection(payload, default_logger=user["name"])
