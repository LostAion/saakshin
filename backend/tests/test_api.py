import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def client(tmp_path, monkeypatch):
    import config
    import database

    db_file = tmp_path / "test_saakshin.db"
    uploads_dir = tmp_path / "uploads"
    audio_dir = uploads_dir / "audio"

    monkeypatch.setattr(config, "DB_PATH", db_file)
    monkeypatch.setattr(config, "UPLOADS_DIR", uploads_dir)
    monkeypatch.setattr(config, "AUDIO_UPLOADS_DIR", audio_dir)
    monkeypatch.setattr(config, "ALLOW_DEMO_RESET", True)
    monkeypatch.setattr(database, "DB_PATH", db_file)

    import main

    with TestClient(main.app) as tc:
        yield tc


def _login(client: TestClient, email: str, pin: str = "1234"):
    resp = client.post("/api/auth/login", json={"email": email, "pin": pin})
    assert resp.status_code == 200
    return resp.json()


def test_health_and_pwa_shell(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["db"] == "ok"

    root = client.get("/")
    assert root.status_code == 200
    assert "Saakshin" in root.text

    sw = client.get("/sw.js")
    assert sw.status_code == 200
    assert sw.headers.get("cache-control") == "no-cache"


def test_auth_required_and_role_isolation(client: TestClient):
    assert client.get("/api/plots").status_code == 401
    assert client.get("/api/export/csv").status_code == 401

    bad = client.post("/api/auth/login", json={"email": "ramesh@saakshin.in", "pin": "0000"})
    assert bad.status_code == 401

    agro = _login(client, "ramesh@saakshin.in")
    agro_headers = {"Authorization": f"Bearer {agro['token']}"}

    # Agronomist can view plots, but cannot perform manager-only actions
    plots_res = client.get("/api/plots", headers=agro_headers)
    assert plots_res.status_code == 200
    assert len(plots_res.json()) == 5

    assert (
        client.post(
            "/api/plots/PLOT-12/request-recheck",
            json={"note": "Check"},
            headers=agro_headers,
        ).status_code
        == 403
    )
    assert client.get("/api/export/csv", headers=agro_headers).status_code == 403
    assert client.post("/api/demo/reset", headers=agro_headers).status_code == 403


def test_manager_recheck_inspection_flow_and_csv_sanitization(client: TestClient):
    mgr = _login(client, "anjali@saakshin.in")
    mgr_headers = {"Authorization": f"Bearer {mgr['token']}"}

    # Flag PLOT-12 for recheck
    recheck = client.post(
        "/api/plots/PLOT-12/request-recheck",
        json={"note": "Verify spray date"},
        headers=mgr_headers,
    )
    assert recheck.status_code == 200
    assert recheck.json()["recheck_requested"] is True

    # Log in as agronomist and inspect
    agro = _login(client, "ramesh@saakshin.in")
    agro_headers = {"Authorization": f"Bearer {agro['token']}"}

    # Voice / text inspect with Sulfur 12d -> Medium risk (10d PHI)
    parsed = client.post(
        "/api/inspect/text",
        json={
            "text": "Plot 12 Patil farm, veraison stage, powdery mildew, sulfur spray 2 g/L, 12 days harvest, 4 tonnes Grade A.",
            "language": "Marathi",
            "plot_id": "PLOT-12",
        },
        headers=agro_headers,
    )
    assert parsed.status_code == 200
    data = parsed.json()
    assert data["mrl_risk"] == "Medium"
    assert data["phi_days"] == 10
    assert data["delay_days"] == 0

    # Voice correction -> 6 tonnes and 25 days -> Low risk
    corrected = client.post(
        "/api/inspect/correct",
        json={
            "current_inspection": data,
            "correction_text": "change yield to 6 tonnes and harvest in 25 days",
            "language": "Marathi",
        },
        headers=agro_headers,
    )
    assert corrected.status_code == 200
    upd = corrected.json()["updated_inspection"]
    assert upd["projected_yield_tonnes"] == 6.0
    assert upd["estimated_harvest_days"] == 25
    assert upd["mrl_risk"] == "Low"

    # Submit inspection with formula-injection payload in transcript & simulated GPS
    created = client.post(
        "/api/inspections",
        json={
            "plot_id": "PLOT-12",
            "crop_issue": "=CMD|' /C calc'!A0",
            "spray_advised": upd["spray_advised"],
            "dosage": upd["dosage"],
            "growth_stage": upd["growth_stage"],
            "estimated_harvest_days": 25,
            "projected_yield_tonnes": 6.0,
            "yield_grade": "Grade A",
            "transcript": "+SUM(1,2)",
            "language": "Marathi",
            "simulated_on_site": True,
        },
        headers=agro_headers,
    )
    assert created.status_code == 200
    rec = created.json()
    assert rec["geo_status"] == "Verified On-Site"
    assert rec["mrl_risk"] == "Low"

    # Recheck flag should now be cleared
    plots = client.get("/api/plots", headers=mgr_headers).json()
    p12 = next(p for p in plots if p["id"] == "PLOT-12")
    assert p12["recheck_requested"] is False

    # CSV export should succeed and neutralize leading = / + characters
    csv_res = client.get("/api/export/csv", headers=mgr_headers)
    assert csv_res.status_code == 200
    csv_text = csv_res.text
    assert "'=CMD|' /C calc'!A0" in csv_text
    assert "'+SUM(1,2)" in csv_text

    # Reset demo data restores 2 initial inspections per plot
    reset_res = client.post("/api/demo/reset", headers=mgr_headers)
    assert reset_res.status_code == 200
    assert reset_res.json()["plots"] == 5


def test_upload_validation_and_traversal_protection(client: TestClient):
    agro = _login(client, "ramesh@saakshin.in")
    headers = {"Authorization": f"Bearer {agro['token']}"}

    # Reject invalid image bytes
    bad_img = client.post(
        "/api/upload/photo",
        files={"file": ("evil.jpg", b"not-a-real-image", "image/jpeg")},
        headers=headers,
    )
    assert bad_img.status_code == 400

    # Accept valid PNG magic bytes and serve via authenticated /uploads
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    ok_img = client.post(
        "/api/upload/photo",
        files={"file": ("leaf.png", png_bytes, "image/png")},
        headers=headers,
    )
    assert ok_img.status_code == 200
    url = ok_img.json()["url"]

    assert client.get(url, headers=headers).status_code == 200
    assert client.get("/uploads/../../etc/passwd", headers=headers).status_code in (403, 404)


def test_create_plot_and_phi_reference(client: TestClient):
    agro = _login(client, "ramesh@saakshin.in")
    headers = {"Authorization": f"Bearer {agro['token']}"}

    phi_res = client.get("/api/phi-chemicals", headers=headers)
    assert phi_res.status_code == 200
    assert len(phi_res.json()) >= 15

    created = client.post(
        "/api/plots",
        json={
            "id": "PLOT-25",
            "name": "Plot 25 – Pawar Vineyard",
            "farmer": "Mahesh Pawar",
            "farmer_phone": "+91 9876543210",
            "crop": "Grapes (Sharad)",
            "region": "Sangli, Maharashtra",
            "survey_no": "Gat No. 74/B",
            "acreage": 3.5,
            "lat": 16.8524,
            "lng": 74.5815,
        },
        headers=headers,
    )
    assert created.status_code == 201
    assert created.json()["id"] == "PLOT-25"
    assert created.json()["farmer_phone"] == "+91 9876543210"

    # Duplicate ID returns 409
    dup = client.post(
        "/api/plots",
        json={
            "id": "PLOT-25",
            "name": "Duplicate",
            "farmer": "Test",
            "crop": "Grapes",
            "region": "Sangli",
            "lat": 16.85,
            "lng": 74.58,
        },
        headers=headers,
    )
    assert dup.status_code == 409
