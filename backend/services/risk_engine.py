import re
from datetime import date, timedelta
from typing import List, Optional, Tuple

from schemas import InspectionStructured, MrlRiskLevel

ORGANIC_SPRAYS = ("neem", "bio", "organic", "none", "water", "trichoderma", "no spray", "no chemical")
CHEMICAL_HINTS = (
    "sulfur",
    "sulphur",
    "imidacloprid",
    "mancozeb",
    "carbendazim",
    "chlorpyrifos",
    "copper",
    "fungicide",
    "pesticide",
    "insecticide",
    "chemical",
    "spray",
)


def is_chemical_spray(spray_advised: str) -> bool:
    spray_lower = (spray_advised or "").lower()
    is_organic = any(term in spray_lower for term in ORGANIC_SPRAYS)
    return (not is_organic) and any(term in spray_lower for term in CHEMICAL_HINTS)


def classify_mrl_risk(spray_advised: str, estimated_harvest_days: int) -> Tuple[MrlRiskLevel, str]:
    """
    Deterministic MRL compliance engine (EU / APEDA Pre-Harvest Interval rules).
    Rule: Chemical spray within 14 days of harvest = High risk.
    """
    if is_chemical_spray(spray_advised):
        if estimated_harvest_days <= 14:
            return (
                "High",
                f"Chemical spray ({spray_advised}) within {estimated_harvest_days}d of harvest (<=14d PHI limit).",
            )
        if estimated_harvest_days <= 21:
            return (
                "Medium",
                f"Chemical spray ({spray_advised}) with {estimated_harvest_days}d buffer (15-21d review window).",
            )
    return (
        "Low",
        f"Compliant pre-harvest window ({estimated_harvest_days}d) for {spray_advised or 'observation'}.",
    )


def compute_safe_export_date(spray_advised: str, estimated_harvest_days: int) -> Tuple[str, int]:
    """
    Computes the Earliest Safe Export Date (PHI Calculator).
    Chemical sprays require a 15-day clearance window to pass EU MRL limits.
    """
    required_phi = 15 if is_chemical_spray(spray_advised) else 0
    delay_days = max(0, required_phi - estimated_harvest_days)
    safe_dt = date.today() + timedelta(days=estimated_harvest_days + delay_days)
    return safe_dt.strftime("%b %d"), delay_days


def build_farmer_advisory(
    plot_id: str,
    spray_advised: str,
    estimated_harvest_days: int,
    safe_export_date: str,
    delay_days: int,
    language: str = "English",
) -> str:
    lang = (language or "English").strip().lower()
    if lang == "marathi":
        if delay_days > 0:
            return (
                f"Saakshin सल्ला ({plot_id}): {spray_advised} फवारणी करा. "
                f"EU MRL तपासणीसाठी काढणी {delay_days} दिवस पुढे ढकला. सुरक्षित निर्यात तारीख: {safe_export_date}."
            )
        return (
            f"Saakshin सल्ला ({plot_id}): {spray_advised} वापरू शकता. "
            f"{estimated_harvest_days} दिवसांत ({safe_export_date}) काढणी सुरक्षित आहे."
        )
    if lang == "hindi":
        if delay_days > 0:
            return (
                f"Saakshin सलाह ({plot_id}): {spray_advised} का छिड़काव करें। "
                f"EU MRL पास करने के लिए कटाई {delay_days} दिन टालें। सुरक्षित निर्यात तिथि: {safe_export_date}।"
            )
        return (
            f"Saakshin सलाह ({plot_id}): {spray_advised} लागू है। "
            f"{estimated_harvest_days} दिनों में ({safe_export_date}) कटाई सुरक्षित है।"
        )
    if lang == "tamil":
        if delay_days > 0:
            return (
                f"Saakshin ஆலோசனை ({plot_id}): {spray_advised} தெளிக்கவும். "
                f"EU MRL பாதுகாப்பிற்கு அறுவடையை {delay_days} நாட்கள் தள்ளி வைக்கவும். பாதுகாப்பான ஏற்றுமதி தேதி: {safe_export_date}."
            )
        return (
            f"Saakshin ஆலோசனை ({plot_id}): {spray_advised} பரிந்துரைக்கப்பட்டது. "
            f"{estimated_harvest_days} நாட்களில் ({safe_export_date}) அறுவடை பாதுகாப்பானது."
        )
    if lang == "telugu":
        if delay_days > 0:
            return (
                f"Saakshin సూచన ({plot_id}): {spray_advised} పిచికారీ చేయండి. "
                f"EU MRL కోసం కోతను {delay_days} రోజులు వాయిదా వేయండి. సురక్షిత ఎగుమతి తేదీ: {safe_export_date}."
            )
        return (
            f"Saakshin సూచన ({plot_id}): {spray_advised} సూచించబడింది. "
            f"{estimated_harvest_days} రోజుల్లో ({safe_export_date}) కోత సురక్షితం."
        )
    if lang == "kannada":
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
        ("sulfur", "Sulfur Spray"),
        ("sulphur", "Sulfur Spray"),
        ("neem oil", "Neem Oil Spray (Organic)"),
        ("neem", "Neem Oil Spray (Organic)"),
        ("imidacloprid", "Imidacloprid 17.8% SL"),
        ("mancozeb", "Mancozeb Fungicide"),
        ("carbendazim", "Carbendazim Spray"),
        ("copper", "Copper Oxychloride"),
        ("spray", "Standard Foliar Spray"),
    ]
    for needle, label in sprays:
        if needle in lower:
            return label
    return "No Chemical Spray"


def _extract_harvest_days(text: str) -> int:
    match = re.search(r"(\d+)\s*(?:days?|divsat|din|naal|roj|d)\b", text, re.IGNORECASE)
    if match:
        return max(1, min(365, int(match.group(1))))
    if "harvest in" in text.lower():
        m2 = re.search(r"harvest\s+in\s+(\d+)", text, re.IGNORECASE)
        if m2:
            return max(1, min(365, int(m2.group(1))))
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
    lower = text.lower()
    if "grade b" in lower:
        return "Grade B"
    return "Grade A"


def parse_transcript(
    text: str,
    language: str = "English",
    plot_id_hint: Optional[str] = None,
    stt_provider: str = "deterministic",
) -> InspectionStructured:
    plot_id = _extract_plot_id(text, plot_id_hint)
    crop_issue = _extract_crop_issue(text)
    spray_advised = _extract_spray(text)
    harvest_days = _extract_harvest_days(text)
    tonnes, is_ambiguous, amb_field, amb_warning, options = _extract_tonnage_and_ambiguity(text)
    grade = _extract_grade(text)
    mrl_risk, mrl_reason = classify_mrl_risk(spray_advised, harvest_days)
    safe_export_date, delay_days = compute_safe_export_date(spray_advised, harvest_days)
    advisory = build_farmer_advisory(
        plot_id, spray_advised, harvest_days, safe_export_date, delay_days, language
    )

    return InspectionStructured(
        plot_id=plot_id,
        crop_issue=crop_issue,
        spray_advised=spray_advised,
        estimated_harvest_days=harvest_days,
        projected_yield_tonnes=tonnes,
        yield_grade=grade,
        mrl_risk=mrl_risk,
        mrl_reason=mrl_reason,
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
    )
