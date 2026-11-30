import sqlite3
import uuid
from collections import defaultdict
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Iterator, List, Optional

import config
from schemas import InspectionCreate, InspectionRecord, PlotCreate, PlotSummary
from services.geo import verify_geofence
from services.risk_engine import (
    build_farmer_advisory,
    evaluate_phi_and_mrl,
)
from services.security import hash_pin, is_hashed_pin, verify_pin

DB_PATH: Path = config.DB_PATH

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
        "survey_no": "Gat No. 142/B",
        "acreage": 4.5,
        "lat": 20.0110,
        "lng": 73.7903,
        "inspections": [
            {
                "id": "insp-12-1",
                "crop_issue": "Canopy Thinning Complete",
                "spray_advised": "Neem Oil Spray (Organic)",
                "dosage": "3 ml/L",
                "growth_stage": "Berry Setting",
                "estimated_harvest_days": 24,
                "projected_yield_tonnes": 4.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 12 Patil farm, berry setting stage, canopy thinning done, neem oil 3 ml/L applied, harvest in 24 days, 4.2 tonnes Grade A.",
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
                "dosage": "2 g/L",
                "growth_stage": "Veraison",
                "estimated_harvest_days": 12,
                "projected_yield_tonnes": 4.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 12 Patil farm, veraison stage, north rows madhe thoda powdery mildew aahe, sulfur spray 2 g/L sangitla aahe, 12 divsat harvest hoil, 4 tonnes Grade A.",
                "language": "Marathi",
                "photo_url": "/static/samples/grape_powdery_mildew.svg",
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
        "survey_no": "Gat No. 88/A",
        "acreage": 3.2,
        "lat": 17.6599,
        "lng": 75.9064,
        "inspections": [
            {
                "id": "insp-07-1",
                "crop_issue": "Fruit Borer Check",
                "spray_advised": "Neem Oil Spray (Organic)",
                "dosage": "3 ml/L",
                "growth_stage": "Fruit Setting",
                "estimated_harvest_days": 28,
                "projected_yield_tonnes": 5.5,
                "yield_grade": "Grade A",
                "transcript": "Plot 07 Deshmukh farm, fruit setting stage, no borer activity, neem oil preventive spray, 28 days to harvest, 5.5 tonnes Grade A.",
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
                "dosage": "2.5 g/L",
                "growth_stage": "Maturity",
                "estimated_harvest_days": 18,
                "projected_yield_tonnes": 5.2,
                "yield_grade": "Grade A",
                "transcript": "Plot 07 Deshmukh farm, maturity stage, mild leaf spot, copper oxychloride 2.5 g/L spray, 18 days harvest, 5.2 tonnes Grade A.",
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
        "survey_no": "Survey 310/2",
        "acreage": 6.0,
        "lat": 12.5186,
        "lng": 78.2137,
        "inspections": [
            {
                "id": "insp-19-1",
                "crop_issue": "Flowering Uniformity",
                "spray_advised": "No Chemical Spray",
                "dosage": "None",
                "growth_stage": "Flowering",
                "estimated_harvest_days": 26,
                "projected_yield_tonnes": 6.4,
                "yield_grade": "Grade A",
                "transcript": "Plot 19 Murugan farm, flowering stage, fruit set looking strong, no chemical spray, 26 days to harvest, 6.4 tonnes Grade A.",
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
                "dosage": "5 ml/L",
                "growth_stage": "Fruit Setting",
                "estimated_harvest_days": 18,
                "projected_yield_tonnes": 6.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 19 Murugan farm, fruit fly problem irukku, neem oil spray pannunga, harvest in 18 days, around 6 tonnes Grade A.",
                "language": "Tamil",
                "photo_url": "/static/samples/mango_orchard.svg",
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
        "survey_no": "Survey 54/C",
        "acreage": 2.8,
        "lat": 16.3067,
        "lng": 80.4365,
        "inspections": [
            {
                "id": "insp-04-1",
                "crop_issue": "Thrips Damage",
                "spray_advised": "Neem Oil Spray (Organic)",
                "dosage": "3 ml/L",
                "growth_stage": "Flowering",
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
                "dosage": "0.5 ml/L",
                "growth_stage": "Maturity",
                "estimated_harvest_days": 10,
                "projected_yield_tonnes": 3.5,
                "yield_grade": "Grade A",
                "transcript": "Plot 04 Reddy farm, maturity stage, leaf curl spotted in block B, imidacloprid 0.5 ml/L spray advised, harvest in 10 days, 3.5 tonnes Grade A.",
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
        "survey_no": "Gat No. 209/1",
        "acreage": 5.0,
        "lat": 20.1436,
        "lng": 74.2397,
        "inspections": [
            {
                "id": "insp-22-1",
                "crop_issue": "Bulb Sizing Normal",
                "spray_advised": "No Chemical Spray",
                "dosage": "None",
                "growth_stage": "Bulb Sizing",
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
                "dosage": "2 g/L",
                "growth_stage": "Maturity",
                "estimated_harvest_days": 6,
                "projected_yield_tonnes": 8.0,
                "yield_grade": "Grade A",
                "transcript": "Plot 22 Kulkarni farm, maturity stage, purple blotch mild symptoms, mancozeb 2 g/L spray advised, harvest in 6 days, 8 tonnes Grade A.",
                "language": "Marathi",
                "geo_status": "Verified On-Site",
                "distance_km": 0.088,
                "geo_label": "Verified On-Site (88 m)",
                "created_at": "2026-11-28T16:10:00Z",
            },
        ],
    },
]


@contextmanager
def _get_conn() -> Iterator[sqlite3.Connection]:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA synchronous = NORMAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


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
            farmer_phone TEXT NOT NULL DEFAULT '',
            crop TEXT NOT NULL,
            region TEXT NOT NULL,
            survey_no TEXT NOT NULL DEFAULT 'Survey 1/A',
            acreage REAL NOT NULL DEFAULT 5.0,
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
            dosage TEXT NOT NULL DEFAULT 'Standard label dose',
            growth_stage TEXT NOT NULL DEFAULT 'Pre-Harvest',
            estimated_harvest_days INTEGER NOT NULL,
            projected_yield_tonnes REAL NOT NULL,
            yield_grade TEXT NOT NULL DEFAULT 'Grade A',
            mrl_risk TEXT NOT NULL,
            mrl_reason TEXT NOT NULL,
            phi_days INTEGER NOT NULL DEFAULT 0,
            phi_reason TEXT NOT NULL DEFAULT '',
            safe_export_date TEXT NOT NULL,
            delay_days INTEGER NOT NULL DEFAULT 0,
            geo_status TEXT NOT NULL DEFAULT 'Verified On-Site',
            distance_km REAL NOT NULL DEFAULT 0.0,
            geo_label TEXT NOT NULL DEFAULT 'Verified On-Site (85 m)',
            photo_url TEXT,
            audio_url TEXT,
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

        CREATE INDEX IF NOT EXISTS idx_inspections_plot_created
            ON inspections (plot_id, created_at DESC);
        """
    )


def _migrate_schema(conn: sqlite3.Connection) -> None:
    """Apply additive, non-destructive schema and credential migrations."""
    plot_cols = {r[1] for r in conn.execute("PRAGMA table_info(plots)").fetchall()}
    if "survey_no" not in plot_cols:
        conn.execute("ALTER TABLE plots ADD COLUMN survey_no TEXT NOT NULL DEFAULT 'Survey 1/A'")
    if "acreage" not in plot_cols:
        conn.execute("ALTER TABLE plots ADD COLUMN acreage REAL NOT NULL DEFAULT 5.0")
    if "recheck_requested" not in plot_cols:
        conn.execute("ALTER TABLE plots ADD COLUMN recheck_requested INTEGER NOT NULL DEFAULT 0")
    if "recheck_note" not in plot_cols:
        conn.execute("ALTER TABLE plots ADD COLUMN recheck_note TEXT")
    if "farmer_phone" not in plot_cols:
        conn.execute("ALTER TABLE plots ADD COLUMN farmer_phone TEXT NOT NULL DEFAULT ''")

    insp_cols = {r[1] for r in conn.execute("PRAGMA table_info(inspections)").fetchall()}
    additive_insp_cols = {
        "dosage": "TEXT NOT NULL DEFAULT 'Standard label dose'",
        "growth_stage": "TEXT NOT NULL DEFAULT 'Pre-Harvest'",
        "phi_days": "INTEGER NOT NULL DEFAULT 0",
        "phi_reason": "TEXT NOT NULL DEFAULT ''",
        "delay_days": "INTEGER NOT NULL DEFAULT 0",
        "audio_url": "TEXT",
        "logged_by": "TEXT",
    }
    for col, col_def in additive_insp_cols.items():
        if col not in insp_cols:
            conn.execute(f"ALTER TABLE inspections ADD COLUMN {col} {col_def}")

    conn.execute(
        "UPDATE inspections SET photo_url = '/static/samples/grape_powdery_mildew.svg' WHERE id = 'insp-12-2' AND photo_url IS NULL"
    )
    conn.execute(
        "UPDATE inspections SET photo_url = '/static/samples/mango_orchard.svg' WHERE id = 'insp-19-2' AND photo_url IS NULL"
    )

    user_rows = conn.execute("SELECT id, pin FROM users").fetchall()
    for row in user_rows:
        if not is_hashed_pin(row["pin"]):
            conn.execute(
                "UPDATE users SET pin = ? WHERE id = ?",
                (hash_pin(row["pin"]), row["id"]),
            )


def _seed_data(conn: sqlite3.Connection) -> None:
    for uid, email, pin, role, name in SEED_USERS:
        conn.execute(
            "INSERT OR IGNORE INTO users (id, email, pin, role, name) VALUES (?, ?, ?, ?, ?)",
            (uid, email, hash_pin(pin), role, name),
        )

    for p in SEED_PLOTS:
        conn.execute(
            """
            INSERT INTO plots (id, name, farmer, crop, region, survey_no, acreage, lat, lng, recheck_requested, recheck_note)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)
            """,
            (
                p["id"],
                p["name"],
                p["farmer"],
                p["crop"],
                p["region"],
                p["survey_no"],
                p["acreage"],
                p["lat"],
                p["lng"],
            ),
        )
        for insp in p["inspections"]:
            days = int(insp["estimated_harvest_days"])
            spray = insp["spray_advised"]
            lang = insp["language"]
            phi_days, delay_days, safe_date, mrl_risk, phi_reason = evaluate_phi_and_mrl(spray, days)
            advisory = build_farmer_advisory(p["id"], spray, days, safe_date, delay_days, lang)
            conn.execute(
                """
                INSERT INTO inspections (
                    id, plot_id, raw_transcript, crop_issue, spray_advised,
                    dosage, growth_stage, estimated_harvest_days, projected_yield_tonnes, yield_grade,
                    mrl_risk, mrl_reason, phi_days, phi_reason, safe_export_date, delay_days,
                    geo_status, distance_km, geo_label, photo_url, audio_url,
                    farmer_advisory_text, language, recorded_at, logged_by, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    insp["id"],
                    p["id"],
                    insp["transcript"],
                    insp["crop_issue"],
                    spray,
                    insp.get("dosage", "Standard label dose"),
                    insp.get("growth_stage", "Pre-Harvest"),
                    days,
                    float(insp["projected_yield_tonnes"]),
                    insp["yield_grade"],
                    mrl_risk,
                    phi_reason,
                    phi_days,
                    phi_reason,
                    safe_date,
                    delay_days,
                    insp["geo_status"],
                    float(insp["distance_km"]),
                    insp["geo_label"],
                    insp.get("photo_url"),
                    insp.get("audio_url"),
                    advisory,
                    lang,
                    insp["created_at"],
                    "Ramesh Patil",
                    insp["created_at"],
                ),
            )


def init_and_seed() -> None:
    with _get_conn() as conn:
        create_tables(conn)
        _migrate_schema(conn)
        if config.SEED_DEMO:
            count = conn.execute("SELECT COUNT(*) FROM plots").fetchone()[0]
            if count == 0:
                _seed_data(conn)


def reset_demo_data() -> None:
    with _get_conn() as conn:
        conn.executescript(
            "DELETE FROM inspections; DELETE FROM plots; DELETE FROM users;"
        )
        create_tables(conn)
        _seed_data(conn)


def check_db_health() -> bool:
    try:
        with _get_conn() as conn:
            conn.execute("SELECT 1").fetchone()
        return True
    except Exception:
        return False


def authenticate_user(email: str, pin: str) -> Optional[Dict]:
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT id, email, pin, role, name FROM users WHERE LOWER(email) = LOWER(?)",
            (email.strip(),),
        ).fetchone()
        if not row or not verify_pin(pin.strip(), row["pin"]):
            return None
        if not is_hashed_pin(row["pin"]):
            conn.execute(
                "UPDATE users SET pin = ? WHERE id = ?",
                (hash_pin(pin.strip()), row["id"]),
            )
        return {
            "id": row["id"],
            "email": row["email"],
            "role": row["role"],
            "name": row["name"],
        }


def _row_to_inspection(row: sqlite3.Row) -> InspectionRecord:
    dist_km = float(row["distance_km"])
    return InspectionRecord(
        id=row["id"],
        plot_id=row["plot_id"],
        crop_issue=row["crop_issue"],
        spray_advised=row["spray_advised"],
        dosage=row["dosage"],
        growth_stage=row["growth_stage"],
        estimated_harvest_days=int(row["estimated_harvest_days"]),
        projected_yield_tonnes=float(row["projected_yield_tonnes"]),
        yield_grade=row["yield_grade"],
        transcript=row["raw_transcript"],
        language=row["language"],
        photo_path=row["photo_url"],
        audio_url=row["audio_url"],
        lat=row["lat"],
        lng=row["lng"],
        simulated_on_site=bool(row["simulated_on_site"]),
        synced_from_offline=bool(row["synced_from_offline"]),
        recorded_at=row["recorded_at"],
        logged_by=row["logged_by"],
        mrl_risk=row["mrl_risk"],
        mrl_reason=row["mrl_reason"],
        phi_days=int(row["phi_days"]),
        phi_reason=row["phi_reason"],
        safe_export_date=row["safe_export_date"],
        delay_days=int(row["delay_days"]),
        farmer_advisory_text=row["farmer_advisory_text"],
        geo_status=row["geo_status"],
        distance_meters=round(dist_km * 1000.0, 1),
        distance_km=dist_km,
        geo_label=row["geo_label"],
        created_at=row["created_at"],
    )


def list_plots() -> List[PlotSummary]:
    with _get_conn() as conn:
        plot_rows = conn.execute(
            "SELECT * FROM plots ORDER BY recheck_requested DESC, id ASC"
        ).fetchall()
        insp_rows = conn.execute(
            "SELECT * FROM inspections ORDER BY created_at DESC"
        ).fetchall()

        by_plot: Dict[str, List[InspectionRecord]] = defaultdict(list)
        for r in insp_rows:
            by_plot[r["plot_id"]].append(_row_to_inspection(r))

        summaries: List[PlotSummary] = []
        for p in plot_rows:
            inspections = by_plot.get(p["id"], [])
            latest = inspections[0] if inspections else None
            summaries.append(
                PlotSummary(
                    id=p["id"],
                    name=p["name"],
                    farmer=p["farmer"],
                    farmer_phone=p["farmer_phone"] if "farmer_phone" in p.keys() else "",
                    crop=p["crop"],
                    region=p["region"],
                    survey_no=p["survey_no"],
                    acreage=float(p["acreage"]),
                    area_acres=float(p["acreage"]),
                    lat=float(p["lat"]),
                    lng=float(p["lng"]),
                    recheck_requested=bool(p["recheck_requested"]),
                    recheck_note=p["recheck_note"],
                    latest_mrl_risk=latest.mrl_risk if latest else "Low",
                    latest_harvest_days=latest.estimated_harvest_days if latest else 30,
                    latest_safe_export_date=latest.safe_export_date if latest else "2026-12-30",
                    latest_delay_days=latest.delay_days if latest else 0,
                    projected_yield_tonnes=latest.projected_yield_tonnes if latest else 0.0,
                    inspections=inspections,
                )
            )
        return summaries


def create_plot(payload: PlotCreate) -> PlotSummary:
    raw_id = (payload.id or "").strip().upper()
    if not raw_id:
        raw_id = f"PLOT-{uuid.uuid4().hex[:4].upper()}"
    with _get_conn() as conn:
        existing = conn.execute("SELECT id FROM plots WHERE id = ?", (raw_id,)).fetchone()
        if existing:
            raise ValueError(f"Plot ID '{raw_id}' already exists")
        conn.execute(
            """
            INSERT INTO plots (id, name, farmer, farmer_phone, crop, region, survey_no, acreage, lat, lng, recheck_requested, recheck_note)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)
            """,
            (
                raw_id,
                payload.name.strip(),
                payload.farmer.strip(),
                payload.farmer_phone.strip(),
                payload.crop.strip(),
                payload.region.strip(),
                payload.survey_no.strip() or "Survey 1/A",
                float(payload.acreage),
                float(payload.lat),
                float(payload.lng),
            ),
        )
    return next(p for p in list_plots() if p.id == raw_id)


def request_recheck(plot_id: str, note: Optional[str] = None) -> Optional[PlotSummary]:
    with _get_conn() as conn:
        existing = conn.execute("SELECT id FROM plots WHERE id = ?", (plot_id,)).fetchone()
        if not existing:
            return None
        conn.execute(
            "UPDATE plots SET recheck_requested = 1, recheck_note = ? WHERE id = ?",
            ((note or "").strip() or "Verify spray date & pre-harvest interval", plot_id),
        )
    return next((s for s in list_plots() if s.id == plot_id), None)


def add_inspection(payload: InspectionCreate, default_logger: str = "Ramesh Patil") -> InspectionRecord:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with _get_conn() as conn:
        plot_row = conn.execute(
            "SELECT id, lat, lng FROM plots WHERE id = ?", (payload.plot_id,)
        ).fetchone()

        if plot_row is None:
            plot_lat, plot_lng = 20.0, 74.0
            conn.execute(
                """
                INSERT INTO plots (id, name, farmer, crop, region, survey_no, acreage, lat, lng, recheck_requested, recheck_note)
                VALUES (?, ?, 'Field Grower', 'Export Produce', 'India', 'Survey 1/A', 5.0, ?, ?, 0, NULL)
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

        conn.execute(
            "UPDATE plots SET recheck_requested = 0, recheck_note = NULL WHERE id = ?",
            (payload.plot_id,),
        )

        phi_days, delay_days, safe_export_date, mrl_risk, phi_reason = evaluate_phi_and_mrl(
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
                dosage, growth_stage, estimated_harvest_days, projected_yield_tonnes, yield_grade,
                mrl_risk, mrl_reason, phi_days, phi_reason, safe_export_date, delay_days,
                geo_status, distance_km, geo_label, photo_url, audio_url,
                farmer_advisory_text, language, lat, lng,
                simulated_on_site, synced_from_offline, recorded_at, logged_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                insp_id,
                payload.plot_id,
                payload.transcript,
                payload.crop_issue,
                payload.spray_advised,
                payload.dosage,
                payload.growth_stage,
                payload.estimated_harvest_days,
                payload.projected_yield_tonnes,
                payload.yield_grade,
                mrl_risk,
                phi_reason,
                phi_days,
                phi_reason,
                safe_export_date,
                delay_days,
                geo_status,
                dist_km,
                geo_label,
                payload.photo_path,
                payload.audio_url,
                advisory,
                payload.language,
                payload.lat,
                payload.lng,
                1 if payload.simulated_on_site else 0,
                1 if payload.synced_from_offline else 0,
                payload.recorded_at or now_iso,
                payload.logged_by or default_logger,
                now_iso,
            ),
        )

        saved_row = conn.execute(
            "SELECT * FROM inspections WHERE id = ?", (insp_id,)
        ).fetchone()
        return _row_to_inspection(saved_row)
