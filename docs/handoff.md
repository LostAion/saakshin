# Saakshin — Engineering & Demo Handoff

## 1. Overview
Saakshin is an offline-first, voice-first field inspection and EU/APEDA MRL export-traceability PWA for Indian agri-exporters and Farmer Producer Organizations (FPOs).

- **Backend:** FastAPI + SQLite (`saakshin.db`) + Sarvam STT (`saaras:v4`) with deterministic fallback, serving the built React PWA from `backend/static/` on a single port (`8000`).
- **Frontend:** Vite + React + Tailwind CSS + Leaflet + Chart.js PWA (`frontend/`), built into `backend/static/` with a cache-first Service Worker (`sw.js`).
- **Legacy Flutter Scaffold:** Preserved on the `flutter-wip` branch; `main` contains only the verified FastAPI + React PWA stack.

---

## 2. Repository Structure

```text
saakshin/
├── render.yaml                      # 1-click Render deployment (rootDir: backend)
├── README.md
├── backend/
│   ├── main.py                      # FastAPI app, security headers, static/PWA & /uploads route
│   ├── config.py                    # Env vars, persistent data paths, upload limits, CORS
│   ├── database.py                  # SQLite WAL schema (users, plots, inspections) + PBKDF2 + seed
│   ├── schemas.py                   # Pydantic request/response models
│   ├── Procfile                     # Railway / Render start command
│   ├── requirements.txt
│   ├── .env.example                 # SAAKSHIN_SECRET_KEY, SARVAM_API_KEY, SARVAM_STT_MODEL
│   ├── routers/
│   │   ├── auth.py                  # POST /api/auth/login, /logout, GET /api/auth/me
│   │   ├── plots.py                 # GET /api/plots (authenticated)
│   │   ├── inspections.py           # /api/upload/photo, /api/inspect/{audio,text,correct}, /api/inspections
│   │   └── manager.py               # /api/plots/{id}/request-recheck, /api/demo/reset, /api/export/csv (manager)
│   ├── services/
│   │   ├── security.py              # PBKDF2 PIN hashing, HMAC-SHA256 tokens & role guards
│   │   ├── sarvam_client.py         # Sarvam STT client + deterministic fallback
│   │   ├── risk_engine.py           # 15-chemical EU/APEDA PHI table, 30-field parser, voice correction
│   │   └── geo.py                   # Haversine 2 km geofence verification
│   ├── static/                      # Built Vite/React PWA + manifest.json + sw.js
│   └── uploads/                     # Persisted crop photos & audio clips (/uploads/audio/)
└── frontend/
    ├── vite.config.js               # base: '/', build.outDir: '../backend/static'
    ├── public/
    │   ├── manifest.json            # Standalone PWA manifest (#14532D)
    │   ├── sw.js                    # Cache-first shell, network-first /api/* & /uploads/*
    │   └── icon.svg
    └── src/
        ├── App.jsx                  # Role-separated Agronomist & Manager shells + Offline Queue Drawer
        ├── i18n/
        │   ├── translations.js      # Full UI translations (en, mr, hi, ta, kn, te)
        │   └── LanguageContext.jsx  # t(key) hook + localStorage persistence
        └── components/
            ├── LoginScreen.jsx      # Email/PIN + 1-tap Ramesh & Anjali demo logins
            ├── AgronomistHome.jsx   # Plot list (Manager Re-Check plots pinned at top)
            ├── InspectionWizard.jsx # 3-step stepper (Camera/GPS -> Voice -> Review -> Success)
            ├── CameraStep.jsx       # Native camera upload + GPS + Leaflet mini-map
            ├── VoiceStep.jsx        # MediaRecorder + live RMS waveform + noise/silence guard + 3 chips
            ├── ReviewStep.jsx       # 6+2 fields, PHI Safe Export callout, Voice Edit, Readback
            ├── SuccessStep.jsx      # WhatsApp vernacular advisory link
            ├── ManagerDashboard.jsx # 4 KPIs, Regional Export Map, Forecast Chart, Reefer Estimator, Alerts
            ├── PlotLedgerModal.jsx  # Chronological ledger, <audio> player, Print Audit Dossier
            └── PlotGeoMap.jsx       # Reusable Leaflet + OpenStreetMap component
```

---

## 3. Demo Accounts & Seeded Data
- **Field Agronomist:** `ramesh@saakshin.in` / PIN `1234`
- **Export Procurement Manager:** `anjali@saakshin.in` / PIN `1234`
- **5 Pre-Seeded Plots (2 historical inspections each):**
  - `PLOT-12` — Patil Farm, Grapes, Nashik (`Gat No. 142/B`, `4.5` acres)
  - `PLOT-07` — Deshmukh Farm, Pomegranates, Solapur (`Gat No. 88/A`, `3.2` acres)
  - `PLOT-19` — Murugan Farm, Mangoes, Krishnagiri (`Survey 310/2`, `6.0` acres)
  - `PLOT-04` — Reddy Farm, Chillies, Guntur (`Survey 54/C`, `2.8` acres)
  - `PLOT-22` — Kulkarni Farm, Onions, Lasalgaon (`Gat No. 209/1`, `5.0` acres)

---

## 4. Running Locally & on a Physical Android Device

### Backend + Built PWA
```bash
cd saakshin/backend
.venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000
```
Open `http://127.0.0.1:8000/` (PWA) or `http://127.0.0.1:8000/docs` (Swagger).

### Rebuilding Frontend (after UI changes)
```bash
cd saakshin/frontend
npm install
npm run build   # Outputs directly to ../backend/static/
```

### Physical Android Phone (Fullscreen PWA over USB)
```bash
adb reverse tcp:8000 tcp:8000
```
Open `http://127.0.0.1:8000` in **Android Chrome** and tap **Add to Home screen / Install app** (localhost is treated as a secure context for microphone access and Service Worker registration).

---

## 5. Key API Endpoints
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Readiness & SQLite health check + STT mode |
| `POST` | `/api/auth/login` | Authenticates `users` table (PBKDF2 PIN) & sets signed session cookie/Bearer token |
| `POST` | `/api/auth/logout` | Clears session cookie |
| `GET` | `/api/auth/me` | Validates active session token |
| `GET` | `/api/plots` | Lists plots (recheck-flagged first) with `survey_no`, `acreage`, and inspections |
| `POST` | `/api/upload/photo` | Validates (magic bytes, <=10 MB) & saves crop image to `uploads/` |
| `POST` | `/api/inspect/audio` | Validates (<=20 MB), saves audio clip to `uploads/audio/`, runs Sarvam STT (`saaras:v4`) + fallback |
| `POST` | `/api/inspect/text` | Deterministic 30-field + PHI/MRL extraction from transcript text |
| `POST` | `/api/inspect/correct` | Hands-free voice correction (`"confirm"` or field update + PHI recompute) |
| `POST` | `/api/inspections` | Persists inspection in SQLite, computes 2 km Haversine geofence, clears recheck flag |
| `POST` | `/api/plots/{id}/request-recheck` | Flags a plot for Agronomist re-inspection (Manager role required) |
| `GET` | `/api/export/csv` | Downloads formula-safe UTF-8 BOM 22-column EU/APEDA compliance CSV (Manager role required) |
| `POST` | `/api/demo/reset` | Resets `saakshin.db` back to the initial 5-plot seed state (Manager role required) |

---

## 6. 3-Minute Demo Flow
1. **Manager Login (`Anjali`):** View KPIs, Regional Export Map, and Reefer Truck Load Estimator. Tap **Request Re-Check** on a High-risk plot, then log out.
2. **Agronomist Login (`Ramesh`):** Switch UI language (e.g., Marathi/Tamil) in the top bar. See the flagged plot pinned at the top with **Manager Re-Check Requested**.
3. **3-Step Inspection Wizard:**
   - **Step 1:** Snap/attach a crop photo and toggle **Simulate On-Site GPS** (`Verified On-Site (45 m)` on the Leaflet mini-map).
   - **Step 2:** Record live audio (shows live waveform + silence/wind guard) or tap a **Simulate Voice Note** chip.
   - **Step 3:** Review `dosage`, `growth_stage`, and the PHI **Earliest Safe Export** callout; test **Voice Edit** (`"6 tonnes, 25 days"`) → **Confirm & Log** → **Share Advisory to Farmer (WhatsApp)**.
4. **Offline Resilience:** Toggle **Offline**, log an inspection, tap **Pending Sync (1)** to inspect the offline queue drawer, then toggle **Online** to auto-sync to SQLite.
5. **Manager Audit:** Log back in as Anjali, verify the re-check flag cleared, open the Plot Ledger to play the `<audio>` clip and preview **Print Audit Dossier**, and download the 22-column **CSV**. Use **Reset Demo Data** in the footer before the next run.
