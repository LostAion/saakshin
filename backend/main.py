import csv
import io
from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from schemas import (
    InspectionCreate,
    InspectionRecord,
    InspectionStructured,
    PlotSummary,
    TextInspectRequest,
)
from services.risk_engine import parse_transcript
from services.sarvam_client import transcribe_audio_with_fallback
from store import store

app = FastAPI(
    title="Saakshin Export Traceability API",
    version="0.1.0",
    description="Voice-first, offline-capable field inspection and MRL compliance backend.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STATIC_DIR = Path(__file__).resolve().parent / "static"
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
def serve_pwa():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "saakshin"}


@app.post("/api/inspect/audio", response_model=InspectionStructured)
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


@app.post("/api/inspect/text", response_model=InspectionStructured)
def inspect_text(payload: TextInspectRequest):
    return parse_transcript(
        text=payload.text,
        language=payload.language,
        plot_id_hint=payload.plot_id,
        stt_provider="text-simulation",
    )


@app.get("/api/plots", response_model=List[PlotSummary])
def get_plots():
    return store.list_plots()


@app.post("/api/inspections", response_model=InspectionRecord)
def create_inspection(payload: InspectionCreate):
    return store.add_inspection(payload)


@app.get("/api/export/csv")
def export_csv():
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "inspection_id",
            "plot_id",
            "plot_name",
            "farmer",
            "crop",
            "region",
            "crop_issue",
            "spray_advised",
            "estimated_harvest_days",
            "projected_yield_tonnes",
            "yield_grade",
            "mrl_risk",
            "mrl_reason",
            "language",
            "synced_from_offline",
            "created_at",
            "transcript",
        ]
    )
    for plot in store.list_plots():
        for insp in plot.inspections:
            writer.writerow(
                [
                    insp.id,
                    plot.id,
                    plot.name,
                    plot.farmer,
                    plot.crop,
                    plot.region,
                    insp.crop_issue,
                    insp.spray_advised,
                    insp.estimated_harvest_days,
                    insp.projected_yield_tonnes,
                    insp.yield_grade,
                    insp.mrl_risk,
                    insp.mrl_reason,
                    insp.language,
                    insp.synced_from_offline,
                    insp.created_at,
                    insp.transcript,
                ]
            )
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=saakshin_traceability_export.csv"},
    )
