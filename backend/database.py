import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from schemas import InspectionCreate, InspectionRecord, PlotSummary
from services.geo import verify_geofence
from services.risk_engine import (
    build_farmer_advisory,
    classify_mrl_risk,
    compute_safe_export_date,
)

DB_PATH = Path(__file__).resolve().parent / "saakshin.db"

SEED_USERS = [
    ("u-ramesh", "ramesh@saakshin.in", "1234", "agronomist", "Ramesh Patil"),
    ("u-anjali", "anjali@saakshin.in", "1234", "manager", "Anjali Deshmukh"),
]

SEED_PLOTS: List[Dict] = [
    {
        "id": "PLOT-12",
        "name": "Plot 12 – Patil Farm",
        "farmer": "Rajesh Patil",
        "crop": "Grapes (Thompson Seedless)",
        "region": "Nashik, Maharashtra",
        "area_acres": 4.5,
        "lat": 20.0110,
        "lng": 73.7903,
        "inspections": [
            {
                "id": "insp-12-1",
                "crop_issue": "Canopy Thinning Complete",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 24,
                "projected_yield_tonnes": 4.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 12 Patil farm, canopy thinning done, neem oil applied, harvest in 24 days, 4.2 tonnes Grade A.",
                "language": "Marathi",
                "geo_status": "Verified On-Site",
                "distance_km": 0.062,
                "geo_label": "Verified On-Site (62 m)",
                "created_at": "2026-11-18T08:30:00Z",
            },
            {
                "id": "insp-12-2",
                "crop_issue": "Powdery Mildew (Early)",
                "spray_advised": "Sulfur Spray",
                "estimated_harvest_days": 12,
                "projected_yield_tonnes": 4.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 12 Patil farm, north rows madhe thoda powdery mildew aahe, sulfur spray sangitla aahe, 12 divsat harvest hoil, 4 tonnes Grade A.",
                "language": "Marathi",
                "geo_status": "Verified On-Site",
                "distance_km": 0.110,
                "geo_label": "Verified On-Site (110 m)",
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
        "lat": 17.6599,
        "lng": 75.9064,
        "inspections": [
            {
                "id": "insp-07-1",
                "crop_issue": "Fruit Borer Check",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 28,
                "projected_yield_tonnes": 5.5,
                "yield_grade": "Grade A",
                "transcript": "Plot 07 Deshmukh farm, no borer activity, neem oil preventive spray, 28 days to harvest, 5.5 tonnes Grade A.",
                "language": "Marathi",
                "geo_status": "Verified On-Site",
                "distance_km": 0.090,
                "geo_label": "Verified On-Site (90 m)",
                "created_at": "2026-11-17T10:00:00Z",
            },
            {
                "id": "insp-07-2",
                "crop_issue": "Bacterial Blight Watch",
                "spray_advised": "Copper Oxychloride",
                "estimated_harvest_days": 18,
                "projected_yield_tonnes": 5.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 07 Deshmukh farm, mild leaf spot, copper oxychloride spray, 18 days harvest, 5.2 tonnes Grade A.",
                "language": "Marathi",
                "geo_status": "Verified On-Site",
                "distance_km": 0.140,
                "geo_label": "Verified On-Site (140 m)",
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
        "lat": 12.5186,
        "lng": 78.2137,
        "inspections": [
            {
                "id": "insp-19-1",
                "crop_issue": "Flowering Uniformity",
                "spray_advised": "No Chemical Spray",
                "estimated_harvest_days": 26,
                "projected_yield_tonnes": 6.4,
                "yield_grade": "Grade A",
                "transcript": "Plot 19 Murugan farm, fruit set looking strong, no chemical spray, 26 days to harvest, 6.4 tonnes Grade A.",
                "language": "Tamil",
                "geo_status": "Verified On-Site",
                "distance_km": 0.075,
                "geo_label": "Verified On-Site (75 m)",
                "created_at": "2026-11-15T07:45:00Z",
            },
            {
                "id": "insp-19-2",
                "crop_issue": "Fruit Fly Infestation",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 18,
                "projected_yield_tonnes": 6.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 19 Murugan farm, fruit fly problem irukku, neem oil spray pannunga, harvest in 18 days, around 6 tonnes Grade A.",
                "language": "Tamil",
                "geo_status": "Verified On-Site",
                "distance_km": 0.120,
                "geo_label": "Verified On-Site (120 m)",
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
        "lat": 16.3067,
        "lng": 80.4365,
        "inspections": [
            {
                "id": "insp-04-1",
                "crop_issue": "Thrips Damage",
                "spray_advised": "Neem Oil Spray (Organic)",
                "estimated_harvest_days": 21,
                "projected_yield_tonnes": 3.8,
                "yield_grade": "Grade A",
                "transcript": "Plot 04 Reddy farm, minor thrips on border, neem oil spray advised, 21 days harvest, 3.8 tonnes Grade A.",
                "language": "Telugu",
                "geo_status": "Verified On-Site",
                "distance_km": 0.095,
                "geo_label": "Verified On-Site (95 m)",
                "created_at": "2026-11-16T09:00:00Z",
            },
            {
                "id": "insp-04-2",
                "crop_issue": "Leaf Curl Virus",
                "spray_advised": "Imidacloprid 17.8% SL",
                "estimated_harvest_days": 10,
                "projected_yield_tonnes": 3.5,
                "yield_grade": "Grade A",
                "transcript": "Plot 04 Reddy farm, leaf curl spotted in block B, imidacloprid spray advised, harvest in 10 days, 3.5 tonnes Grade A.",
                "language": "Telugu",
                "geo_status": "Verified On-Site",
                "distance_km": 0.135,
                "geo_label": "Verified On-Site (135 m)",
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
        "lat": 20.1436,
        "lng": 74.2397,
        "inspections": [
            {
                "id": "insp-22-1",
                "crop_issue": "Bulb Sizing Normal",
                "spray_advised": "No Chemical Spray",
                "estimated_harvest_days": 14,
                "projected_yield_tonnes": 8.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 22 Kulkarni farm, bulb sizing on schedule, no spray needed, 14 days to harvest, 8.2 tonnes Grade A.",
                "language": "Marathi",
                "geo_status": "Verified On-Site",
                "distance_km": 0.050,
                "geo_label": "Verified On-Site (50 m)",
                "created_at": "2026-11-19T07:30:00Z",
            },
            {
                "id": "insp-22-2",
                "crop_issue": "Purple Blotch (Mild)",
                "spray_advised": "Mancozeb Fungicide",
                "estimated_harvest_days": 6,
                "projected_yield_tonnes": 8.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 22 Kulkarni farm, purple blotch mild symptoms, mancozeb spray advised, harvest in 6 days, 8 tonnes Grade A.",
                "language": "Marathi",
                "geo_status": "Verified On-Site",
                "distance_km": 0.088,
                "geo_label": "Verified On-Site (88 m)",
                "created_at": "2026-11-28T16:10:00Z",
            },
        ],
    },
]


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def create_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            pin TEXT NOT NULL,
            role TEXT NOT NULL,
            name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS plots (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            farmer TEXT NOT NULL,
            crop TEXT NOT NULL,
            region TEXT NOT NULL,
            area_acres REAL NOT NULL,
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            recheck_requested INTEGER NOT NULL DEFAULT 0,
            recheck_note TEXT
        );

        CREATE TABLE IF NOT EXISTS inspections (
            id TEXT PRIMARY KEY,
            plot_id TEXT NOT NULL,
            raw_transcript TEXT NOT NULL DEFAULT '',
            crop_issue TEXT NOT NULL,
            spray_advised TEXT NOT NULL,
            estimated_harvest_days INTEGER NOT NULL,
            projected_yield_tonnes REAL NOT NULL,
            yield_grade TEXT NOT NULL DEFAULT 'Grade A',
            mrl_risk TEXT NOT NULL,
            mrl_reason TEXT NOT NULL,
            safe_export_date TEXT NOT NULL,
            delay_days INTEGER NOT NULL DEFAULT 0,
            geo_status TEXT NOT NULL DEFAULT 'Verified On-Site',
            distance_km REAL NOT NULL DEFAULT 0.0,
            geo_label TEXT NOT NULL DEFAULT 'Verified On-Site (85 m)',
            photo_url TEXT,
            farmer_advisory_text TEXT NOT NULL DEFAULT '',
            language TEXT NOT NULL DEFAULT 'English',
            lat REAL,
            lng REAL,
            simulated_on_site INTEGER NOT NULL DEFAULT 0,
            synced_from_offline INTEGER NOT NULL DEFAULT 0,
            recorded_at TEXT,
            logged_by TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE
        );
        """
    )
    conn.commit()


def _seed_data(conn: sqlite3.Connection) -> None:
    for uid, email, pin, role, name in SEED_USERS:
        conn.execute(
            "INSERT INTO users (id, email, pin, role, name) VALUES (?, ?, ?, ?, ?)",
            (uid, email, pin, role, name),
        )

    for p in SEED_PLOTS:
        conn.execute(
            """
            INSERT INTO plots (id, name, farmer, crop, region, area_acres, lat, lng, recheck_requested, recheck_note)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)
            """,
            (p["id"], p["name"], p["farmer"], p["crop"], p["region"], p["area_acres"], p["lat"], p["lng"]),
        )
        for insp in p["inspections"]:
            days = int(insp["estimated_harvest_days"])
            spray = insp["spray_advised"]
            lang = insp["language"]
            mrl_risk, mrl_reason = classify_mrl_risk(spray, days)
            safe_date, delay_days = compute_safe_export_date(spray, days)
            advisory = build_farmer_advisory(p["id"], spray, days, safe_date, delay_days, lang)
            conn.execute(
                """
                INSERT INTO inspections (
                    id, plot_id, raw_transcript, crop_issue, spray_advised,
                    estimated_harvest_days, projected_yield_tonnes, yield_grade,
                    mrl_risk, mrl_reason, safe_export_date, delay_days,
                    geo_status, distance_km, geo_label, photo_url,
                    farmer_advisory_text, language, recorded_at, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    insp["id"],
                    p["id"],
                    insp["transcript"],
                    insp["crop_issue"],
                    spray,
                    days,
                    float(insp["projected_yield_tonnes"]),
                    insp["yield_grade"],
                    mrl_risk,
                    mrl_reason,
                    safe_date,
                    delay_days,
                    insp["geo_status"],
                    float(insp["distance_km"]),
                    insp["geo_label"],
                    None,
                    advisory,
                    lang,
                    insp["created_at"],
                    insp["created_at"],
                ),
            )
    conn.commit()


def init_and_seed() -> None:
    with _get_conn() as conn:
        create_tables(conn)
        count = conn.execute("SELECT COUNT(*) FROM plots").fetchone()[0]
        if count == 0:
            _seed_data(conn)


def reset_demo_data() -> None:
    with _get_conn() as conn:
        create_tables(conn)
        conn.execute("DELETE FROM inspections")
        conn.execute("DELETE FROM plots")
        conn.execute("DELETE FROM users")
        conn.commit()
        _seed_data(conn)


def authenticate_user(email: str, pin: str) -> Optional[Dict]:
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT email, pin, role, name FROM users WHERE LOWER(email) = LOWER(?)",
            (email.strip(),),
        ).fetchone()
        if not row or row["pin"] != pin.strip():
            return None
        return {"email": row["email"], "role": row["role"], "name": row["name"]}


def _row_to_inspection(row: sqlite3.Row) -> InspectionRecord:
    return InspectionRecord(
        id=row["id"],
        plot_id=row["plot_id"],
        crop_issue=row["crop_issue"],
        spray_advised=row["spray_advised"],
        estimated_harvest_days=int(row["estimated_harvest_days"]),
        projected_yield_tonnes=float(row["projected_yield_tonnes"]),
        yield_grade=row["yield_grade"],
        transcript=row["raw_transcript"],
        language=row["language"],
        photo_path=row["photo_url"],
        lat=row["lat"],
        lng=row["lng"],
        simulated_on_site=bool(row["simulated_on_site"]),
        synced_from_offline=bool(row["synced_from_offline"]),
        recorded_at=row["recorded_at"],
        logged_by=row["logged_by"],
        mrl_risk=row["mrl_risk"],
        mrl_reason=row["mrl_reason"],
        safe_export_date=row["safe_export_date"],
        delay_days=int(row["delay_days"]),
        farmer_advisory_text=row["farmer_advisory_text"],
        geo_status=row["geo_status"],
        distance_meters=round(float(row["distance_km"]) * 1000.0, 1),
        geo_label=row["geo_label"],
        created_at=row["created_at"],
    )


def list_plots() -> List[PlotSummary]:
    with _get_conn() as conn:
        plot_rows = conn.execute(
            "SELECT * FROM plots ORDER BY recheck_requested DESC, id ASC"
        ).fetchall()
        summaries: List[PlotSummary] = []
        for p in plot_rows:
            insp_rows = conn.execute(
                "SELECT * FROM inspections WHERE plot_id = ? ORDER BY created_at DESC",
                (p["id"],),
            ).fetchall()
            inspections = [_row_to_inspection(r) for r in insp_rows]
            latest = inspections[0] if inspections else None
            summaries.append(
                PlotSummary(
                    id=p["id"],
                    name=p["name"],
                    farmer=p["farmer"],
                    crop=p["crop"],
                    region=p["region"],
                    area_acres=float(p["area_acres"]),
                    lat=float(p["lat"]),
                    lng=float(p["lng"]),
                    recheck_requested=bool(p["recheck_requested"]),
                    recheck_note=p["recheck_note"],
                    latest_mrl_risk=latest.mrl_risk if latest else "Low",
                    latest_harvest_days=latest.estimated_harvest_days if latest else 30,
                    latest_safe_export_date=latest.safe_export_date if latest else "Dec 30",
                    latest_delay_days=latest.delay_days if latest else 0,
                    projected_yield_tonnes=latest.projected_yield_tonnes if latest else 0.0,
                    inspections=inspections,
                )
            )
        return summaries


def request_recheck(plot_id: str, note: Optional[str] = None) -> Optional[PlotSummary]:
    with _get_conn() as conn:
        existing = conn.execute("SELECT id FROM plots WHERE id = ?", (plot_id,)).fetchone()
        if not existing:
            return None
        conn.execute(
            "UPDATE plots SET recheck_requested = 1, recheck_note = ? WHERE id = ?",
            (note or "Verify spray date & pre-harvest interval", plot_id),
        )
        conn.commit()
    return next((s for s in list_plots() if s.id == plot_id), None)


def add_inspection(payload: InspectionCreate) -> InspectionRecord:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with _get_conn() as conn:
        plot_row = conn.execute(
            "SELECT id, lat, lng FROM plots WHERE id = ?", (payload.plot_id,)
        ).fetchone()

        if plot_row is None:
            plot_lat, plot_lng = 20.0, 74.0
            conn.execute(
                """
                INSERT INTO plots (id, name, farmer, crop, region, area_acres, lat, lng, recheck_requested, recheck_note)
                VALUES (?, ?, 'Field Grower', 'Export Produce', 'India', 5.0, ?, ?, 0, NULL)
                """,
                (payload.plot_id, f"{payload.plot_id} – Custom Farm", plot_lat, plot_lng),
            )
        else:
            plot_lat, plot_lng = float(plot_row["lat"]), float(plot_row["lng"])

        geo_status, dist_m, geo_label = verify_geofence(
            plot_lat,
            plot_lng,
            payload.lat,
            payload.lng,
            payload.simulated_on_site,
        )
        dist_km = round(dist_m / 1000.0, 3)

        # Clear recheck flag automatically when Agronomist logs a new inspection
        conn.execute(
            "UPDATE plots SET recheck_requested = 0, recheck_note = NULL WHERE id = ?",
            (payload.plot_id,),
        )

        mrl_risk, mrl_reason = classify_mrl_risk(
            payload.spray_advised, payload.estimated_harvest_days
        )
        safe_export_date, delay_days = compute_safe_export_date(
            payload.spray_advised, payload.estimated_harvest_days
        )
        advisory = build_farmer_advisory(
            payload.plot_id,
            payload.spray_advised,
            payload.estimated_harvest_days,
            safe_export_date,
            delay_days,
            payload.language,
        )

        insp_id = f"insp-{uuid.uuid4().hex[:8]}"
        conn.execute(
            """
            INSERT INTO inspections (
                id, plot_id, raw_transcript, crop_issue, spray_advised,
                estimated_harvest_days, projected_yield_tonnes, yield_grade,
                mrl_risk, mrl_reason, safe_export_date, delay_days,
                geo_status, distance_km, geo_label, photo_url,
                farmer_advisory_text, language, lat, lng,
                simulated_on_site, synced_from_offline, recorded_at, logged_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                insp_id,
                payload.plot_id,
                payload.transcript,
                payload.crop_issue,
                payload.spray_advised,
                payload.estimated_harvest_days,
                payload.projected_yield_tonnes,
                payload.yield_grade,
                mrl_risk,
                mrl_reason,
                safe_export_date,
                delay_days,
                geo_status,
                dist_km,
                geo_label,
                payload.photo_path,
                advisory,
                payload.language,
                payload.lat,
                payload.lng,
                1 if payload.simulated_on_site else 0,
                1 if payload.synced_from_offline else 0,
                payload.recorded_at or now_iso,
                payload.logged_by,
                now_iso,
            ),
        )
        conn.commit()

        saved_row = conn.execute(
            "SELECT * FROM inspections WHERE id = ?", (insp_id,)
        ).fetchone()
        return _row_to_inspection(saved_row)


init_and_seed()
