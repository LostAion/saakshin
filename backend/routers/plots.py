import html
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse

import database
from schemas import PlotCreate, PlotSummary
from services.risk_engine import list_phi_chemicals
from services.security import get_current_user

router = APIRouter(prefix="/api", tags=["plots"])
public_router = APIRouter(tags=["public-passport"])


@router.get("/plots", response_model=List[PlotSummary])
def get_plots(_user: Dict = Depends(get_current_user)):
    return database.list_plots()


@router.post("/plots", response_model=PlotSummary, status_code=201)
def add_plot(payload: PlotCreate, _user: Dict = Depends(get_current_user)):
    try:
        return database.create_plot(payload)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.get("/phi-chemicals")
def get_phi_chemicals(_user: Dict = Depends(get_current_user)) -> List[Dict[str, Any]]:
    return list_phi_chemicals()


@public_router.get("/lot/{plot_id}", response_class=HTMLResponse)
def public_lot_passport(plot_id: str):
    plots = database.list_plots()
    plot = next((p for p in plots if p.id.upper() == plot_id.strip().upper()), None)
    if not plot:
        raise HTTPException(status_code=404, detail="Lot not found")

    risk_color = (
        "#BE123C"
        if plot.latest_mrl_risk == "High"
        else "#B45309"
        if plot.latest_mrl_risk == "Medium"
        else "#166534"
    )
    risk_bg = (
        "#FFE4E6"
        if plot.latest_mrl_risk == "High"
        else "#FEF3C7"
        if plot.latest_mrl_risk == "Medium"
        else "#DCFCE7"
    )
    gate_label = (
        f"HOLD — Safe Export: {plot.latest_safe_export_date}"
        if plot.latest_mrl_risk == "High"
        else "BUFFER REVIEW — Lab MRL Check Recommended"
        if plot.latest_mrl_risk == "Medium"
        else "CLEARED FOR EU / APEDA EXPORT DISPATCH"
    )

    rows_html = ""
    for insp in plot.inspections[:4]:
        rows_html += f"""
        <div class="card">
          <div class="row-top">
            <strong>{html.escape(insp.created_at.split('T')[0])}</strong>
            <span class="pill">{html.escape(insp.mrl_risk)} MRL</span>
          </div>
          <div class="meta">{html.escape(insp.geo_label)} · Stage: {html.escape(insp.growth_stage)}</div>
          <div class="grid">
            <div><span>Issue:</span> {html.escape(insp.crop_issue)}</div>
            <div><span>Spray:</span> {html.escape(insp.spray_advised)} ({html.escape(insp.dosage)})</div>
            <div><span>Harvest / PHI:</span> {insp.estimated_harvest_days}d / {insp.phi_days}d PHI</div>
            <div><span>Yield:</span> {insp.projected_yield_tonnes} t ({html.escape(insp.yield_grade)})</div>
          </div>
        </div>
        """

    page = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Saakshin Lot Passport · {html.escape(plot.id)}</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; background: #FAF6EE; color: #1B2B1F; margin: 0; padding: 16px; }}
    .wrap {{ max-width: 560px; margin: 0 auto; background: #fff; border: 2px solid #2E4735; border-radius: 18px; overflow: hidden; box-shadow: 0 4px 0 #2E4735; }}
    .hdr {{ background: #2E4735; color: #fff; padding: 16px; }}
    .hdr small {{ color: #A7E399; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; }}
    .hdr h1 {{ margin: 4px 0 2px; font-size: 20px; }}
    .hdr p {{ margin: 0; font-size: 13px; color: #D8F5CC; }}
    .gate {{ background: {risk_bg}; color: {risk_color}; padding: 12px 16px; font-weight: 800; font-size: 13px; border-bottom: 2px solid #2E4735; }}
    .body {{ padding: 16px; display: grid; gap: 12px; }}
    .specs {{ display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px; background: #F4FAEF; padding: 12px; border-radius: 12px; border: 1px solid #CFE0C3; }}
    .specs span {{ color: #526B58; font-weight: 700; display: block; font-size: 10px; text-transform: uppercase; }}
    .card {{ border: 1px solid #CFE0C3; border-radius: 12px; padding: 12px; font-size: 12px; }}
    .row-top {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }}
    .pill {{ background: #2E4735; color: #D8F5CC; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 800; }}
    .meta {{ color: #526B58; font-size: 11px; margin-bottom: 8px; font-weight: 600; }}
    .grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }}
    .grid span {{ font-weight: 700; color: #526B58; }}
    .ftr {{ text-align: center; padding: 12px; font-size: 11px; color: #526B58; border-top: 1px solid #E6EADF; }}
    a.btn {{ display: inline-block; margin-top: 6px; background: #A7E399; color: #1D3222; padding: 8px 14px; border-radius: 10px; border: 2px solid #2E4735; font-weight: 800; text-decoration: none; font-size: 12px; }}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hdr">
      <small>Saakshin Verified Export Lot Passport</small>
      <h1>{html.escape(plot.name)}</h1>
      <p>{html.escape(plot.crop)} · {html.escape(plot.region)}</p>
    </div>
    <div class="gate">{html.escape(gate_label)}</div>
    <div class="body">
      <div class="specs">
        <div><span>Lot / Plot ID</span><strong>{html.escape(plot.id)}</strong></div>
        <div><span>Survey / Gat No.</span><strong>{html.escape(plot.survey_no)} ({plot.acreage} ac)</strong></div>
        <div><span>Registered Grower</span><strong>{html.escape(plot.farmer)}</strong></div>
        <div><span>GPS Geofence</span><strong>{plot.lat:.4f}, {plot.lng:.4f}</strong></div>
      </div>
      <div style="font-size:12px;font-weight:800;text-transform:uppercase;color:#526B58;">Verified Inspection Ledger</div>
      {rows_html}
    </div>
    <div class="ftr">
      <div>Deterministic EU / APEDA MRL Pre-Harvest Verification</div>
      <a class="btn" href="/">Open Saakshin App</a>
    </div>
  </div>
</body>
</html>"""
    return HTMLResponse(content=page)
