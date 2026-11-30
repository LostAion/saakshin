# Saakshin — Offline-First, Voice-First Export Traceability

Saakshin is a field inspection and EU/APEDA MRL compliance app built for Indian agri-exporters and Farmer Producer Organizations (FPOs), delivered as a zero-build installable **Mobile PWA** served directly from FastAPI.

## Architecture

```
saakshin/
└── backend/                 # FastAPI + Pydantic + Sarvam STT (saaras:v4) + Mobile PWA
    ├── main.py              # REST API + PWA static host (0.0.0.0:8000, CORS enabled)
    ├── schemas.py           # 6-field structured inspection & plot schemas
    ├── store.py             # JSON-backed store pre-seeded with 5 Indian export plots
    ├── services/
    │   ├── sarvam_client.py # Sarvam STT with graceful deterministic fallback
    │   └── risk_engine.py   # Deterministic MRL PHI classifier & ambiguity detector
    └── static/
        ├── index.html       # Single-file Mobile PWA (Tailwind CSS + Chart.js + Offline localStorage queue)
        ├── manifest.json    # Standalone PWA manifest (#14532D theme)
        └── icon.svg         # App icon
```

*(Note: An experimental Flutter client scaffold is preserved on the `flutter-wip` branch.)*

## 1. Run Backend & Mobile PWA (`saakshin/backend`)

```bash
cd saakshin/backend
uv venv && source .venv/bin/activate
uv pip install -r requirements.txt
cp .env.example .env   # Optional: add SARVAM_API_KEY (deterministic fallback works without it)
uvicorn main:app --host 0.0.0.0 --port 8000
```

- **Mobile PWA:** `http://127.0.0.1:8000/`
- **Swagger Docs:** `http://127.0.0.1:8000/docs`

### Key Endpoints
- `GET /` — Installable Mobile PWA (`manifest.json` standalone mode).
- `POST /api/inspect/audio` — Multipart audio (`wav`/`m4a`/`webm`) + `language` + `plot_id` → Sarvam STT (`saaras:v4`) + structured 6-field extraction.
- `POST /api/inspect/text` — Raw transcript → structured 6-field inspection + deterministic MRL risk + ambiguity detection.
- `GET /api/plots` — Returns the 5 pre-seeded Indian export plots with longitudinal inspections.
- `POST /api/inspections` — Persists a confirmed (or offline-synced) inspection.
- `GET /api/export/csv` — Downloads the full export traceability ledger as CSV.

## 2. Running on a Physical Android Phone (Fullscreen PWA)

Forward port `8000` over USB so Android Chrome's `http://127.0.0.1:8000` reaches your laptop's FastAPI server (and acts as a secure context for microphone recording and PWA installation):

```bash
adb reverse tcp:8000 tcp:8000
```

Open `http://127.0.0.1:8000` in **Android Chrome**, tap **Add to Home screen / Install app**, and launch Saakshin fullscreen.

## 3. Deterministic MRL Compliance Rule
- **High Risk:** Chemical spray (e.g., Sulfur, Imidacloprid, Mancozeb) logged within **14 days** of harvest.
- **Medium Risk:** Chemical spray logged within **15–21 days** of harvest.
- **Low Risk:** Organic/Neem/No spray, or **>21 days** pre-harvest interval.
