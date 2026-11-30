import re
from typing import List, Optional, Tuple
from schemas import InspectionStructured, MrlRiskLevel

ORGANIC_SPRAYS = ("neem", "bio", "organic", "none", "water", "trichoderma", "no spray")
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


def classify_mrl_risk(spray_advised: str, estimated_harvest_days: int) -> Tuple[MrlRiskLevel, str]:
    """
    Deterministic MRL compliance engine (EU / APEDA Pre-Harvest Interval rules).
    Rule: Chemical spray within 14 days of harvest = High risk.
    """
    spray_lower = (spray_advised or "").lower()
    is_organic = any(term in spray_lower for term in ORGANIC_SPRAYS)
    is_chemical = (not is_organic) and any(term in spray_lower for term in CHEMICAL_HINTS)

    if is_chemical:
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
    if "grade a" in lower or "export" in lower:
        return "Grade A"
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

    return InspectionStructured(
        plot_id=plot_id,
        crop_issue=crop_issue,
        spray_advised=spray_advised,
        estimated_harvest_days=harvest_days,
        projected_yield_tonnes=tonnes,
        yield_grade=grade,
        mrl_risk=mrl_risk,
        mrl_reason=mrl_reason,
        is_ambiguous=is_ambiguous,
        ambiguity_field=amb_field,
        ambiguity_warning=amb_warning,
        clarification_options=options,
        transcript=text.strip(),
        language=language,
        stt_provider=stt_provider,
    )
