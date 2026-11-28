# Saakshin — Offline-First, Voice-First Export Traceability

Saakshin is a field inspection and EU/APEDA MRL export-traceability PWA for Indian agri-exporters and Farmer Producer Organizations (FPOs).

## Architecture

```text
saakshin/
├── Dockerfile                 # Multi-stage Node + Python production container
├── render.yaml                # Render deployment blueprint (rootDir: backend)
├── docs/handoff.md            # Engineering & demo handoff guide
├── backend/                   # FastAPI + SQLite (WAL) + Sarvam STT (saaras:v4)
│   ├── config.py              # Environment, storage paths, upload limits & CORS
│   ├── main.py                # REST API, security headers & built PWA host
│   ├── database.py            # SQLite schema, PBKDF2 auth & plot/inspection store
│   ├── schemas.py             # Pydantic request/response models
│   ├── routers/               # auth, plots, inspections, manager endpoints
│   ├── services/              # security, risk_engine (15-chem PHI), geo, sarvam_client
│   └── static/                # Built Vite/React PWA + manifest.json + sw.js
└── frontend/                  # Vite + React + Tailwind CSS + Leaflet + Chart.js PWA
    ├── public/                # manifest.json, sw.js, icon.svg
    └── src/                   # Components, offline/MRL parity engine, 6-language i18n
```

*(Note: An experimental Flutter client scaffold is preserved on the `flutter-wip` branch.)*

## 1. Run Backend & Built PWA (`saakshin/backend`)

```bash
cd saakshin/backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Optional: add SARVAM_API_KEY & SAAKSHIN_SECRET_KEY
uvicorn main:app --host 0.0.0.0 --port 8000
```

- **Mobile PWA:** `http://127.0.0.1:8000/`
- **Health Check:** `http://127.0.0.1:8000/health`
- **Swagger Docs (dev):** `http://127.0.0.1:8000/docs`

### Rebuild Frontend (`saakshin/frontend`)

```bash
cd saakshin/frontend
npm ci
npm run build   # Outputs directly to ../backend/static/
```

## 2. Running on a Physical Android Phone (Fullscreen PWA)

```bash
adb reverse tcp:8000 tcp:8000
```

Open `http://127.0.0.1:8000` in **Android Chrome**, tap **Add to Home screen / Install app**, and launch Saakshin fullscreen.

## 3. Deterministic EU/APEDA PHI & MRL Compliance Rules
- **High Risk:** `estimated_harvest_days < phi_days` (violates EU MRL; computes delay days & Earliest Safe Export Date).
- **Medium Risk:** `phi_days <= estimated_harvest_days <= phi_days + 5` (tight 5-day safety buffer).
- **Low Risk:** Organic / Zero-PHI (`0` days) or `estimated_harvest_days > phi_days + 5`.
