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
            "plot_id",
            "plot_name",
            "farmer",
            "crop",
            "region",
            "plot_lat",
            "plot_lng",
            "crop_issue",
            "spray_advised",
            "estimated_harvest_days",
            "safe_export_date",
            "delay_days",
            "projected_yield_tonnes",
            "yield_grade",
            "mrl_risk",
            "mrl_reason",
            "geo_status",
            "distance_meters",
            "geo_label",
            "language",
            "synced_from_offline",
            "created_at",
            "transcript",
        ]
    )
    for plot in database.list_plots():
        for insp in plot.inspections:
            writer.writerow(
                [
                    insp.id,
                    plot.id,
                    plot.name,
                    plot.farmer,
                    plot.crop,
                    plot.region,
                    plot.lat,
                    plot.lng,
                    insp.crop_issue,
                    insp.spray_advised,
                    insp.estimated_harvest_days,
                    insp.safe_export_date,
                    insp.delay_days,
                    insp.projected_yield_tonnes,
                    insp.yield_grade,
                    insp.mrl_risk,
                    insp.mrl_reason,
                    insp.geo_status,
                    insp.distance_meters,
                    insp.geo_label,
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
