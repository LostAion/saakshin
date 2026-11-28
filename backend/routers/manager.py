import csv
import io
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response

import config
import database
from schemas import PlotSummary, RecheckRequest
from services.security import require_manager

router = APIRouter(prefix="/api", tags=["manager"])


def _safe_csv_cell(value: Any) -> Any:
    """Prevent CSV formula injection when opened in spreadsheet applications."""
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


@router.post("/plots/{plot_id}/request-recheck", response_model=PlotSummary)
def request_recheck(
    plot_id: str,
    payload: RecheckRequest,
    _user: Dict = Depends(require_manager),
):
    updated = database.request_recheck(plot_id, payload.note)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Plot {plot_id} not found")
    return updated


@router.post("/demo/reset")
def reset_demo(_user: Dict = Depends(require_manager)):
    if not config.ALLOW_DEMO_RESET:
        raise HTTPException(
            status_code=403,
            detail="Demo reset is disabled in this environment.",
        )
    database.reset_demo_data()
    return {"status": "reset", "plots": len(database.list_plots())}


@router.get("/export/csv")
def export_csv(_user: Dict = Depends(require_manager)):
    output = io.StringIO()
    output.write("\ufeff")  # UTF-8 BOM for clean Excel rendering of Indic scripts
    writer = csv.writer(output)
    writer.writerow(
        [
            "inspection_id",
            "created_at",
            "plot_id",
            "farm_name",
            "survey_no",
            "acreage",
            "crop_variety",
            "agronomist",
            "geo_status",
            "distance_km",
            "growth_stage",
            "crop_issue",
            "spray_advised",
            "dosage",
            "phi_days",
            "estimated_harvest_days",
            "safe_export_date",
            "projected_yield_tonnes",
            "grade",
            "mrl_risk",
            "phi_reason",
            "raw_transcript",
        ]
    )
    for plot in database.list_plots():
        for insp in plot.inspections:
            row = [
                insp.id,
                insp.created_at,
                plot.id,
                plot.name,
                plot.survey_no,
                plot.acreage,
                plot.crop,
                insp.logged_by or "Ramesh Patil",
                insp.geo_status,
                insp.distance_km,
                insp.growth_stage,
                insp.crop_issue,
                insp.spray_advised,
                insp.dosage,
                insp.phi_days,
                insp.estimated_harvest_days,
                insp.safe_export_date,
                insp.projected_yield_tonnes,
                insp.yield_grade,
                insp.mrl_risk,
                insp.phi_reason,
                insp.transcript,
            ]
            writer.writerow([_safe_csv_cell(cell) for cell in row])

    return Response(
        content=output.getvalue().encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=saakshin_traceability_export.csv",
            "Cache-Control": "no-store",
        },
    )
