import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List

from schemas import InspectionCreate, InspectionRecord, PlotSummary
from services.risk_engine import classify_mrl_risk

DATA_FILE = Path(__file__).resolve().parent / "data" / "store.json"

SEED_PLOTS: List[Dict] = [
    {
        "id": "PLOT-12",
        "name": "Plot 12 – Patil Farm",
        "farmer": "Rajesh Patil",
        "crop": "Grapes (Thompson Seedless)",
        "region": "Nashik, Maharashtra",
        "area_acres": 4.5,
        "inspections": [
            {
                "id": "insp-12-1",
                "plot_id": "PLOT-12",
                "crop_issue": "Canopy Thinning Complete",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 24,
                "projected_yield_tonnes": 4.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 12 Patil farm, canopy thinning done, neem oil applied, harvest in 24 days, 4.2 tonnes Grade A.",
                "language": "Marathi",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-18T08:30:00Z",
                "created_at": "2026-11-18T08:30:00Z",
            },
            {
                "id": "insp-12-2",
                "plot_id": "PLOT-12",
                "crop_issue": "Powdery Mildew (Early)",
                "spray_advised": "Sulfur Spray",
                "estimated_harvest_days": 12,
                "projected_yield_tonnes": 4.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 12 Patil farm, north rows madhe thoda powdery mildew aahe, sulfur spray sangitla aahe, 12 divsat harvest hoil, 4 tonnes Grade A.",
                "language": "Marathi",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-26T09:15:00Z",
                "created_at": "2026-11-26T09:15:00Z",
            },
        ],
    },
    {
        "id": "PLOT-07",
        "name": "Plot 07 – Deshmukh Farm",
        "farmer": "Suresh Deshmukh",
        "crop": "Pomegranates (Bhagwa)",
        "region": "Solapur, Maharashtra",
        "area_acres": 6.0,
        "inspections": [
            {
                "id": "insp-07-1",
                "plot_id": "PLOT-07",
                "crop_issue": "Fruit Borer Check",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 28,
                "projected_yield_tonnes": 5.5,
                "yield_grade": "Grade A",
                "transcript": "Plot 07 Deshmukh farm, no borer activity, neem oil preventive spray, 28 days to harvest, 5.5 tonnes Grade A.",
                "language": "Marathi",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-17T10:00:00Z",
                "created_at": "2026-11-17T10:00:00Z",
            },
            {
                "id": "insp-07-2",
                "plot_id": "PLOT-07",
                "crop_issue": "Bacterial Blight Watch",
                "spray_advised": "Copper Oxychloride",
                "estimated_harvest_days": 18,
                "projected_yield_tonnes": 5.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 07 Deshmukh farm, mild leaf spot, copper oxychloride spray, 18 days harvest, 5.2 tonnes Grade A.",
                "language": "Marathi",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-25T11:20:00Z",
                "created_at": "2026-11-25T11:20:00Z",
            },
        ],
    },
    {
        "id": "PLOT-19",
        "name": "Plot 19 – Murugan Farm",
        "farmer": "K. Murugan",
        "crop": "Mangoes (Alphonso)",
        "region": "Krishnagiri, Tamil Nadu",
        "area_acres": 8.0,
        "inspections": [
            {
                "id": "insp-19-1",
                "plot_id": "PLOT-19",
                "crop_issue": "Flowering Uniformity",
                "spray_advised": "No Chemical Spray",
                "estimated_harvest_days": 26,
                "projected_yield_tonnes": 6.4,
                "yield_grade": "Grade A",
                "transcript": "Plot 19 Murugan farm, fruit set looking strong, no chemical spray, 26 days to harvest, 6.4 tonnes Grade A.",
                "language": "Tamil",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-15T07:45:00Z",
                "created_at": "2026-11-15T07:45:00Z",
            },
            {
                "id": "insp-19-2",
                "plot_id": "PLOT-19",
                "crop_issue": "Fruit Fly Infestation",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 18,
                "projected_yield_tonnes": 6.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 19 Murugan farm, fruit fly problem irukku, neem oil spray pannunga, harvest in 18 days, around 6 tonnes Grade A.",
                "language": "Tamil",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-24T08:10:00Z",
                "created_at": "2026-11-24T08:10:00Z",
            },
        ],
    },
    {
        "id": "PLOT-04",
        "name": "Plot 04 – Reddy Farm",
        "farmer": "Venkat Reddy",
        "crop": "Chillies (Teja S17)",
        "region": "Guntur, Andhra Pradesh",
        "area_acres": 5.0,
        "inspections": [
            {
                "id": "insp-04-1",
                "plot_id": "PLOT-04",
                "crop_issue": "Thrips Damage",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 21,
                "projected_yield_tonnes": 3.8,
                "yield_grade": "Grade A",
                "transcript": "Plot 04 Reddy farm, minor thrips on border, neem oil spray advised, 21 days harvest, 3.8 tonnes Grade A.",
                "language": "Telugu",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-16T09:00:00Z",
                "created_at": "2026-11-16T09:00:00Z",
            },
            {
                "id": "insp-04-2",
                "plot_id": "PLOT-04",
                "crop_issue": "Leaf Curl Virus",
                "spray_advised": "Imidacloprid 17.8% SL",
                "estimated_harvest_days": 10,
                "projected_yield_tonnes": 3.5,
                "yield_grade": "Grade A",
                "transcript": "Plot 04 Reddy farm, leaf curl spotted in block B, imidacloprid spray advised, harvest in 10 days, 3.5 tonnes Grade A.",
                "language": "Telugu",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-27T14:20:00Z",
                "created_at": "2026-11-27T14:20:00Z",
            },
        ],
    },
    {
        "id": "PLOT-22",
        "name": "Plot 22 – Kulkarni Farm",
        "farmer": "Anil Kulkarni",
        "crop": "Onions (Nashik Red)",
        "region": "Lasalgaon, Maharashtra",
        "area_acres": 7.5,
        "inspections": [
            {
                "id": "insp-22-1",
                "plot_id": "PLOT-22",
                "crop_issue": "Bulb Sizing Normal",
                "spray_advised": "No Chemical Spray",
                "estimated_harvest_days": 14,
                "projected_yield_tonnes": 8.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 22 Kulkarni farm, bulb sizing on schedule, no spray needed, 14 days to harvest, 8.2 tonnes Grade A.",
                "language": "Marathi",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-19T07:30:00Z",
                "created_at": "2026-11-19T07:30:00Z",
            },
            {
                "id": "insp-22-2",
                "plot_id": "PLOT-22",
                "crop_issue": "Purple Blotch (Mild)",
                "spray_advised": "Mancozeb Fungicide",
                "estimated_harvest_days": 6,
                "projected_yield_tonnes": 8.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 22 Kulkarni farm, purple blotch mild symptoms, mancozeb spray advised, harvest in 6 days, 8 tonnes Grade A.",
                "language": "Marathi",
                "photo_path": None,
                "synced_from_offline": False,
                "recorded_at": "2026-11-28T16:10:00Z",
                "created_at": "2026-11-28T16:10:00Z",
            },
        ],
    },
]


def _enrich_inspection(raw: Dict) -> InspectionRecord:
    mrl_risk, mrl_reason = classify_mrl_risk(
        raw.get("spray_advised", ""),
        int(raw.get("estimated_harvest_days", 14)),
    )
    return InspectionRecord(
        id=raw["id"],
        plot_id=raw["plot_id"],
        crop_issue=raw["crop_issue"],
        spray_advised=raw["spray_advised"],
        estimated_harvest_days=int(raw["estimated_harvest_days"]),
        projected_yield_tonnes=float(raw["projected_yield_tonnes"]),
        yield_grade=raw.get("yield_grade", "Grade A"),
        transcript=raw.get("transcript", ""),
        language=raw.get("language", "English"),
        photo_path=raw.get("photo_path"),
        synced_from_offline=bool(raw.get("synced_from_offline", False)),
        recorded_at=raw.get("recorded_at"),
        mrl_risk=mrl_risk,
        mrl_reason=mrl_reason,
        created_at=raw["created_at"],
    )


class JsonInspectionStore:
    def __init__(self, path: Path = DATA_FILE) -> None:
        self.path = path
        self._plots: List[Dict] = []
        self._load_or_seed()

    def _load_or_seed(self) -> None:
        if self.path.exists():
            try:
                data = json.loads(self.path.read_text(encoding="utf-8"))
                if isinstance(data, list) and data:
                    self._plots = data
                    return
            except Exception:
                pass
        self._plots = json.loads(json.dumps(SEED_PLOTS))
        self._save()

    def _save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self._plots, indent=2), encoding="utf-8")

    def list_plots(self) -> List[PlotSummary]:
        summaries: List[PlotSummary] = []
        for p in self._plots:
            inspections = [_enrich_inspection(i) for i in p.get("inspections", [])]
            inspections.sort(key=lambda x: x.created_at, reverse=True)
            latest = inspections[0] if inspections else None
            summaries.append(
                PlotSummary(
                    id=p["id"],
                    name=p["name"],
                    farmer=p["farmer"],
                    crop=p["crop"],
                    region=p["region"],
                    area_acres=float(p["area_acres"]),
                    latest_mrl_risk=latest.mrl_risk if latest else "Low",
                    latest_harvest_days=latest.estimated_harvest_days if latest else 30,
                    projected_yield_tonnes=latest.projected_yield_tonnes if latest else 0.0,
                    inspections=inspections,
                )
            )
        return summaries

    def add_inspection(self, payload: InspectionCreate) -> InspectionRecord:
        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        raw = {
            "id": f"insp-{uuid.uuid4().hex[:8]}",
            "plot_id": payload.plot_id,
            "crop_issue": payload.crop_issue,
            "spray_advised": payload.spray_advised,
            "estimated_harvest_days": payload.estimated_harvest_days,
            "projected_yield_tonnes": payload.projected_yield_tonnes,
            "yield_grade": payload.yield_grade,
            "transcript": payload.transcript,
            "language": payload.language,
            "photo_path": payload.photo_path,
            "synced_from_offline": payload.synced_from_offline,
            "recorded_at": payload.recorded_at or now_iso,
            "created_at": now_iso,
        }

        target_plot = next((p for p in self._plots if p["id"] == payload.plot_id), None)
        if target_plot is None:
            target_plot = {
                "id": payload.plot_id,
                "name": f"{payload.plot_id} – Custom Farm",
                "farmer": "Field Grower",
                "crop": "Export Produce",
                "region": "India",
                "area_acres": 5.0,
                "inspections": [],
            }
            self._plots.append(target_plot)

        target_plot.setdefault("inspections", []).append(raw)
        self._save()
        return _enrich_inspection(raw)


store = JsonInspectionStore()
