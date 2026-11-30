import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, UploadFile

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

router = APIRouter(prefix="/api", tags=["inspections"])

UPLOADS_DIR = Path(__file__).resolve().parent.parent / "uploads"
AUDIO_UPLOADS_DIR = UPLOADS_DIR / "audio"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


@router.post("/upload/photo")
async def upload_photo(file: UploadFile = File(...)):
    ext = Path(file.filename or "crop.jpg").suffix.lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        ext = ".jpg"
    filename = f"crop_{uuid.uuid4().hex[:10]}{ext}"
    dest = UPLOADS_DIR / filename
    data = await file.read()
    dest.write_bytes(data)
    return {"filename": filename, "url": f"/uploads/{filename}"}


@router.post("/inspect/audio", response_model=InspectionStructured)
async def inspect_audio(
    file: UploadFile = File(...),
    language: str = Form("English"),
    plot_id: Optional[str] = Form(None),
):
    audio_bytes = await file.read()
    ext = Path(file.filename or "inspection.webm").suffix.lower()
    if ext not in (".webm", ".wav", ".m4a", ".ogg", ".mp3"):
        ext = ".webm"
    audio_filename = f"insp_{uuid.uuid4().hex[:12]}{ext}"
    audio_dest = AUDIO_UPLOADS_DIR / audio_filename
    audio_dest.write_bytes(audio_bytes)
    audio_url = f"/uploads/audio/{audio_filename}"

    transcript, provider = await transcribe_audio_with_fallback(
        audio_bytes=audio_bytes,
        filename=audio_filename,
        content_type=file.content_type,
        language=language,
        plot_id=plot_id,
    )
    return parse_transcript(
        text=transcript,
        language=language,
        plot_id_hint=plot_id,
        stt_provider=provider,
        audio_url=audio_url,
    )


@router.post("/inspect/text", response_model=InspectionStructured)
def inspect_text(payload: TextInspectRequest):
    return parse_transcript(
        text=payload.text,
        language=payload.language,
        plot_id_hint=payload.plot_id,
        stt_provider="text-simulation",
    )


@router.post("/inspect/correct")
def correct_inspection(payload: VoiceCorrectRequest):
    return apply_voice_correction(
        current_inspection=payload.current_inspection,
        correction_text=payload.correction_text,
        language=payload.language,
    )


@router.post("/inspections", response_model=InspectionRecord)
def create_inspection(payload: InspectionCreate):
    return database.add_inspection(payload)
