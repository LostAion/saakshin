import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, Form, UploadFile

from schemas import (
    InspectionCreate,
    InspectionRecord,
    InspectionStructured,
    TextInspectRequest,
)
from services.risk_engine import parse_transcript
from services.sarvam_client import transcribe_audio_with_fallback
from store import store

router = APIRouter(prefix="/api", tags=["inspections"])

UPLOADS_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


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
    transcript, provider = await transcribe_audio_with_fallback(
        audio_bytes=audio_bytes,
        filename=file.filename or "inspection.m4a",
        content_type=file.content_type,
        language=language,
        plot_id=plot_id,
    )
    return parse_transcript(
        text=transcript,
        language=language,
        plot_id_hint=plot_id,
        stt_provider=provider,
    )


@router.post("/inspect/text", response_model=InspectionStructured)
def inspect_text(payload: TextInspectRequest):
    return parse_transcript(
        text=payload.text,
        language=payload.language,
        plot_id_hint=payload.plot_id,
        stt_provider="text-simulation",
    )


@router.post("/inspections", response_model=InspectionRecord)
def create_inspection(payload: InspectionCreate):
    return store.add_inspection(payload)
