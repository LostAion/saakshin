import csv
import io

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

import database
from schemas import PlotSummary, RecheckRequest

router = APIRouter(prefix="/api", tags=["manager"])


@router.post("/plots/{plot_id}/request-recheck", response_model=PlotSummary)
def request_recheck(plot_id: str, payload: RecheckRequest):
    updated = database.request_recheck(plot_id, payload.note)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Plot {plot_id} not found")
    return updated


@router.post("/demo/reset")
def reset_demo():
    database.reset_demo_data()
    return {"status": "reset", "plots": len(database.list_plots())}


@router.get("/export/csv")
def export_csv():
    output = io.StringIO()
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
            writer.writerow(
                [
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
            )
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=saakshin_traceability_export.csv"},
    )
