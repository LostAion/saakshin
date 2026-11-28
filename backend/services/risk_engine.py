import re
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple

from schemas import InspectionStructured, MrlRiskLevel

# Deterministic EU/APEDA Pre-Harvest Interval (PHI) Lookup Table (days)
PHI_LOOKUP: List[Tuple[Tuple[str, ...], int, str]] = [
    (("neem", "organic", "bio-fungicide", "biofungicide", "no chemical", "no spray", "trichoderma", "water", "none"), 0, "Organic / Zero-PHI"),
    (("carbendazim",), 25, "Carbendazim"),
    (("imidacloprid",), 21, "Imidacloprid"),
    (("chlorpyrifos",), 21, "Chlorpyrifos"),
    (("mancozeb",), 15, "Mancozeb"),
    (("acephate",), 15, "Acephate"),
    (("propiconazole",), 15, "Propiconazole"),
    (("copper oxychloride", "copper"), 14, "Copper Oxychloride"),
    (("dimethoate",), 14, "Dimethoate"),
    (("hexaconazole",), 14, "Hexaconazole"),
    (("thiamethoxam",), 14, "Thiamethoxam"),
    (("sulfur", "sulphur"), 10, "Sulfur"),
    (("azoxystrobin",), 7, "Azoxystrobin"),
    (("emamectin",), 7, "Emamectin Benzoate"),
    (("gibberellic", "ga3"), 7, "Gibberellic Acid"),
]


def list_phi_chemicals() -> List[Dict[str, Any]]:
    """Return structured list of supported chemicals and their EU/APEDA PHI days."""
    items: List[Dict[str, Any]] = []
    for keywords, days, label in PHI_LOOKUP:
        items.append(
            {
                "name": label,
                "phi_days": days,
                "category": "Organic / Zero-PHI" if days == 0 else "Synthetic (EU MRL Tracked)",
                "keywords": list(keywords[:3]),
            }
        )
    return items


def lookup_phi_days(spray_advised: str) -> Tuple[int, str, bool]:
    """
    Returns (phi_days, canonical_chemical_name, is_organic).
    Falls back to 14 days for unknown synthetic chemicals.
    """
    lower = (spray_advised or "").strip().lower()
    if not lower:
        return 0, "No Chemical Spray", True

    for keywords, days, label in PHI_LOOKUP:
        if any(kw in lower for kw in keywords):
            return days, label, (days == 0)

    return 14, spray_advised.strip(), False


def evaluate_phi_and_mrl(
    spray_advised: str, estimated_harvest_days: int
) -> Tuple[int, int, str, MrlRiskLevel, str]:
    """
    Computes (phi_days, delay_days, safe_export_date_iso, mrl_risk, phi_reason).
    Rules:
      - High: estimated_harvest_days < phi_days
      - Medium: phi_days <= estimated_harvest_days <= phi_days + 5 (and phi_days > 0)
      - Low: otherwise
    """
    phi_days, chem_label, is_organic = lookup_phi_days(spray_advised)
    delay_days = max(0, phi_days - estimated_harvest_days)
    safe_dt = date.today() + timedelta(days=estimated_harvest_days + delay_days)
    safe_export_date = safe_dt.isoformat()

    if is_organic or phi_days == 0:
        mrl_risk: MrlRiskLevel = "Low"
        phi_reason = f"{spray_advised or chem_label} is organic (0-day PHI) — cleared for export."
    elif estimated_harvest_days < phi_days:
        mrl_risk = "High"
        phi_reason = (
            f"{chem_label} requires a {phi_days}-day PHI — harvest in {estimated_harvest_days}d "
            f"violates EU MRL by {delay_days} days."
        )
    elif estimated_harvest_days <= phi_days + 5:
        mrl_risk = "Medium"
        phi_reason = (
            f"{chem_label} requires a {phi_days}-day PHI — harvest in {estimated_harvest_days}d "
            f"is within a tight 5-day buffer."
        )
    else:
        mrl_risk = "Low"
        phi_reason = (
            f"{chem_label} ({phi_days}-day PHI) cleared with {estimated_harvest_days - phi_days}d safety margin."
        )

    return phi_days, delay_days, safe_export_date, mrl_risk, phi_reason


def classify_mrl_risk(spray_advised: str, estimated_harvest_days: int) -> Tuple[MrlRiskLevel, str]:
    _, _, _, risk, reason = evaluate_phi_and_mrl(spray_advised, estimated_harvest_days)
    return risk, reason


def compute_safe_export_date(spray_advised: str, estimated_harvest_days: int) -> Tuple[str, int]:
    _, delay_days, safe_iso, _, _ = evaluate_phi_and_mrl(spray_advised, estimated_harvest_days)
    return safe_iso, delay_days


def build_farmer_advisory(
    plot_id: str,
    spray_advised: str,
    estimated_harvest_days: int,
    safe_export_date: str,
    delay_days: int,
    language: str = "English",
) -> str:
    lang = (language or "English").strip().lower()
    if lang in ("marathi", "mr"):
        if delay_days > 0:
            return (
                f"Saakshin सल्ला ({plot_id}): {spray_advised} फवारणी करा. "
                f"EU MRL तपासणीसाठी काढणी {delay_days} दिवस पुढे ढकला. सुरक्षित निर्यात तारीख: {safe_export_date}."
            )
        return (
            f"Saakshin सल्ला ({plot_id}): {spray_advised} वापरू शकता. "
            f"{estimated_harvest_days} दिवसांत ({safe_export_date}) काढणी सुरक्षित आहे."
        )
    if lang in ("hindi", "hi"):
        if delay_days > 0:
            return (
                f"Saakshin सलाह ({plot_id}): {spray_advised} का छिड़काव करें। "
                f"EU MRL पास करने के लिए कटाई {delay_days} दिन टालें। सुरक्षित निर्यात तिथि: {safe_export_date}।"
            )
        return (
            f"Saakshin सलाह ({plot_id}): {spray_advised} लागू है। "
            f"{estimated_harvest_days} दिनों में ({safe_export_date}) कटाई सुरक्षित है।"
        )
    if lang in ("tamil", "ta"):
        if delay_days > 0:
            return (
                f"Saakshin ஆலோசனை ({plot_id}): {spray_advised} தெளிக்கவும். "
                f"EU MRL பாதுகாப்பிற்கு அறுவடையை {delay_days} நாட்கள் தள்ளி வைக்கவும். பாதுகாப்பான ஏற்றுமதி தேதி: {safe_export_date}."
            )
        return (
            f"Saakshin ஆலோசனை ({plot_id}): {spray_advised} பரிந்துரைக்கப்பட்டது. "
            f"{estimated_harvest_days} நாட்களில் ({safe_export_date}) அறுவடை பாதுகாப்பானது."
        )
    if lang in ("telugu", "te"):
        if delay_days > 0:
            return (
                f"Saakshin సూచన ({plot_id}): {spray_advised} పిచికారీ చేయండి. "
                f"EU MRL కోసం కోతను {delay_days} రోజులు వాయిదా వేయండి. సురక్షిత ఎగుమతి తేదీ: {safe_export_date}."
            )
        return (
            f"Saakshin సూచన ({plot_id}): {spray_advised} సూచించబడింది. "
            f"{estimated_harvest_days} రోజుల్లో ({safe_export_date}) కోత సురక్షితం."
        )
    if lang in ("kannada", "kn"):
        if delay_days > 0:
            return (
                f"Saakshin ಸಲಹೆ ({plot_id}): {spray_advised} ಸಿಂಪಡಿಸಿ. "
                f"EU MRL ಗಾಗಿ ಕೊಯ್ಲನ್ನು {delay_days} ದಿನ ಮುಂದೂಡಿ. ಸುರಕ್ಷಿತ ರಫ್ತು ದಿನಾಂಕ: {safe_export_date}."
            )
        return (
            f"Saakshin ಸಲಹೆ ({plot_id}): {spray_advised} ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ. "
            f"{estimated_harvest_days} ದಿನಗಳಲ್ಲಿ ({safe_export_date}) ಕೊಯ್ಲು ಸುರಕ್ಷಿತವಾಗಿದೆ."
        )

    if delay_days > 0:
        return (
            f"Saakshin Advisory ({plot_id}): Apply {spray_advised}. "
            f"Delay harvest by {delay_days} days to clear EU MRL. Earliest Safe Export: {safe_export_date}."
        )
    return (
        f"Saakshin Advisory ({plot_id}): {spray_advised} logged. "
        f"Harvest in {estimated_harvest_days} days ({safe_export_date}) is EU MRL compliant."
    )


def _extract_plot_id(text: str, plot_id_hint: Optional[str]) -> str:
    match = re.search(r"\bplot\s*#?\s*0*(\d+)\b", text, re.IGNORECASE)
    if match:
        num = int(match.group(1))
        return f"PLOT-{num:02d}"
    if plot_id_hint:
        return plot_id_hint
    return "PLOT-12"


def _extract_crop_issue(text: str) -> str:
    lower = text.lower()
    issues = [
        ("powdery mildew", "Powdery Mildew"),
        ("downy mildew", "Downy Mildew"),
        ("fruit fly", "Fruit Fly Infestation"),
        ("thrips", "Thrips Damage"),
        ("anthracnose", "Anthracnose"),
        ("purple blotch", "Purple Blotch"),
        ("leaf curl", "Leaf Curl Virus"),
        ("mite", "Red Spider Mite"),
        ("blight", "Early Blight"),
    ]
    for needle, label in issues:
        if needle in lower:
            return label
    return "Routine Canopy Check"


def _extract_spray(text: str) -> str:
    lower = text.lower()
    sprays = [
        ("imidacloprid", "Imidacloprid 17.8% SL"),
        ("carbendazim", "Carbendazim Spray"),
        ("chlorpyrifos", "Chlorpyrifos 20% EC"),
        ("mancozeb", "Mancozeb Fungicide"),
        ("acephate", "Acephate 75% SP"),
        ("propiconazole", "Propiconazole 25% EC"),
        ("hexaconazole", "Hexaconazole 5% EC"),
        ("dimethoate", "Dimethoate 30% EC"),
        ("thiamethoxam", "Thiamethoxam 25% WG"),
        ("copper", "Copper Oxychloride"),
        ("azoxystrobin", "Azoxystrobin 23% SC"),
        ("emamectin", "Emamectin Benzoate"),
        ("gibberellic", "Gibberellic Acid (GA3)"),
        ("sulfur", "Sulfur Spray"),
        ("sulphur", "Sulfur Spray"),
        ("neem oil", "Neem Oil Spray (Organic)"),
        ("neem", "Neem Oil Spray (Organic)"),
        ("bio-fungicide", "Bio-Fungicide (Organic)"),
        ("organic", "Organic Bio-Spray"),
        ("spray", "Standard Foliar Spray"),
    ]
    for needle, label in sprays:
        if needle in lower:
            return label
    return "No Chemical Spray"


def _extract_dosage(text: str) -> str:
    m = re.search(
        r"\b(\d+(?:\.\d+)?\s*(?:ml|g|gm|grams?|kg|l)\s*(?:/|per)\s*(?:l|liter|litre|acre|ha))\b",
        text,
        re.IGNORECASE,
    )
    if m:
        raw = re.sub(r"\s+", " ", m.group(1)).strip()
        return raw.replace(" per ", "/").replace("liter", "L").replace("litre", "L")
    return "Standard label dose"


def _extract_growth_stage(text: str) -> str:
    lower = text.lower()
    stages = [
        ("veraison", "Veraison"),
        ("berry setting", "Berry Setting"),
        ("fruit-setting", "Fruit Setting"),
        ("fruit setting", "Fruit Setting"),
        ("flowering", "Flowering"),
        ("maturity", "Maturity"),
        ("bulb sizing", "Bulb Sizing"),
        ("vegetative", "Vegetative"),
    ]
    for needle, label in stages:
        if needle in lower:
            return label
    return "Pre-Harvest"


def _extract_harvest_days(text: str) -> int:
    match = re.search(r"(\d+)\s*(?:days?|divsat|din|naal|roj|d)\b", text, re.IGNORECASE)
    if match:
        return max(0, min(365, int(match.group(1))))
    if "harvest in" in text.lower():
        m2 = re.search(r"harvest\s+in\s+(\d+)", text, re.IGNORECASE)
        if m2:
            return max(0, min(365, int(m2.group(1))))
    return 14


def _extract_tonnage_and_ambiguity(text: str) -> Tuple[float, bool, Optional[str], Optional[str], List[float]]:
    lower = text.lower()
    or_match = re.search(
        r"(\d+(?:\.\d+)?)\s+or\s+(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|mt)?",
        lower,
    )
    has_wind = "wind" in lower or "..." in text or "unclear" in lower or "noise" in lower
    if or_match:
        opt1 = float(or_match.group(1))
        opt2 = float(or_match.group(2))
        return (
            opt1,
            True,
            "projected_yield_tonnes",
            "High wind noise / ambiguous tonnage detected",
            [opt1, opt2],
        )

    ton_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|mt)\b", lower)
    if ton_match:
        val = float(ton_match.group(1))
        if has_wind:
            return (
                val,
                True,
                "projected_yield_tonnes",
                "High wind noise / ambiguous tonnage detected",
                [val, val * 10 if val < 10 else round(val / 10, 1)],
            )
        return val, False, None, None, []

    if has_wind:
        return (
            4.0,
            True,
            "projected_yield_tonnes",
            "High wind noise / ambiguous tonnage detected",
            [4.0, 40.0],
        )
    return 5.0, False, None, None, []


def _extract_grade(text: str) -> str:
    if "grade b" in text.lower():
        return "Grade B"
    return "Grade A"


def parse_transcript(
    text: str,
    language: str = "English",
    plot_id_hint: Optional[str] = None,
    stt_provider: str = "deterministic",
    audio_url: Optional[str] = None,
) -> InspectionStructured:
    plot_id = _extract_plot_id(text, plot_id_hint)
    crop_issue = _extract_crop_issue(text)
    spray_advised = _extract_spray(text)
    dosage = _extract_dosage(text)
    growth_stage = _extract_growth_stage(text)
    harvest_days = _extract_harvest_days(text)
    tonnes, is_ambiguous, amb_field, amb_warning, options = _extract_tonnage_and_ambiguity(text)
    grade = _extract_grade(text)

    phi_days, delay_days, safe_export_date, mrl_risk, phi_reason = evaluate_phi_and_mrl(
        spray_advised, harvest_days
    )
    advisory = build_farmer_advisory(
        plot_id, spray_advised, harvest_days, safe_export_date, delay_days, language
    )

    return InspectionStructured(
        plot_id=plot_id,
        crop_issue=crop_issue,
        spray_advised=spray_advised,
        dosage=dosage,
        growth_stage=growth_stage,
        estimated_harvest_days=harvest_days,
        projected_yield_tonnes=tonnes,
        yield_grade=grade,
        mrl_risk=mrl_risk,
        mrl_reason=phi_reason,
        phi_days=phi_days,
        phi_reason=phi_reason,
        safe_export_date=safe_export_date,
        delay_days=delay_days,
        farmer_advisory_text=advisory,
        is_ambiguous=is_ambiguous,
        ambiguity_field=amb_field,
        ambiguity_warning=amb_warning,
        clarification_options=options,
        transcript=text.strip(),
        language=language,
        stt_provider=stt_provider,
        audio_url=audio_url,
    )


def apply_voice_correction(
    current_inspection: Dict[str, Any],
    correction_text: str,
    language: str = "en",
) -> Dict[str, Any]:
    """
    Deterministic hands-free voice correction engine.
    Supports 'confirm' intents or targeted field updates with immediate PHI/MRL recomputation.
    """
    updated = dict(current_inspection)
    text = (correction_text or "").strip()
    lower = text.lower()

    confirm_phrases = ("confirm karo", "confirm", "save", "haan", "ho", "yes", "done")
    has_field_change = bool(
        re.search(
            r"(?:tonnes?|tons?|days?|yield|harvest|spray|neem|sulfur|imidacloprid|mancozeb|grade|dosage|ml|gram|veraison|flowering)",
            lower,
        )
    )
    if any(p in lower for p in confirm_phrases) and not has_field_change:
        return {
            "action": "confirm",
            "updated_fields": [],
            "updated_inspection": updated,
        }

    updated_fields: List[str] = []

    ton_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|mt)\b", lower)
    if not ton_match:
        ton_match = re.search(r"yield\s+(?:to\s+)?(\d+(?:\.\d+)?)", lower)
    if ton_match:
        updated["projected_yield_tonnes"] = float(ton_match.group(1))
        updated_fields.append("projected_yield_tonnes")

    days_match = re.search(r"(\d+)\s*(?:days?|divsat|din|naal|d)\b", lower)
    if not days_match:
        days_match = re.search(r"harvest\s+(?:to\s+|in\s+)?(\d+)", lower)
    if days_match:
        updated["estimated_harvest_days"] = max(0, min(365, int(days_match.group(1))))
        updated_fields.append("estimated_harvest_days")

    extracted_spray = _extract_spray(text)
    if extracted_spray != "No Chemical Spray" or "no spray" in lower or "no chemical" in lower:
        updated["spray_advised"] = extracted_spray
        updated_fields.append("spray_advised")

    extracted_dosage = _extract_dosage(text)
    if extracted_dosage != "Standard label dose":
        updated["dosage"] = extracted_dosage
        updated_fields.append("dosage")

    if "grade b" in lower:
        updated["yield_grade"] = "Grade B"
        updated_fields.append("yield_grade")
    elif "grade a" in lower:
        updated["yield_grade"] = "Grade A"
        updated_fields.append("yield_grade")

    extracted_stage = _extract_growth_stage(text)
    if extracted_stage != "Pre-Harvest":
        updated["growth_stage"] = extracted_stage
        updated_fields.append("growth_stage")

    # Recompute PHI, MRL risk, Safe Export Date, and Farmer Advisory
    spray_val = updated.get("spray_advised", "No Chemical Spray")
    days_val = int(updated.get("estimated_harvest_days", 14))
    phi_days, delay_days, safe_date, mrl_risk, phi_reason = evaluate_phi_and_mrl(
        spray_val, days_val
    )
    updated["phi_days"] = phi_days
    updated["delay_days"] = delay_days
    updated["safe_export_date"] = safe_date
    updated["mrl_risk"] = mrl_risk
    updated["mrl_reason"] = phi_reason
    updated["phi_reason"] = phi_reason
    updated["farmer_advisory_text"] = build_farmer_advisory(
        updated.get("plot_id", "PLOT-12"),
        spray_val,
        days_val,
        safe_date,
        delay_days,
        language or updated.get("language", "English"),
    )

    return {
        "action": "update",
        "updated_fields": updated_fields,
        "updated_inspection": updated,
    }
