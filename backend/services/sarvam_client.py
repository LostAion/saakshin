import logging
import os
from typing import Optional, Tuple

import httpx
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("saakshin.sarvam")

SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"
AGRI_KEYTERMS = "powdery mildew, sulfur spray, imidacloprid, mancozeb, neem oil, Grade A, tonnes, Plot"

LANGUAGE_CODE_MAP = {
    "marathi": "mr-IN",
    "hindi": "hi-IN",
    "tamil": "ta-IN",
    "kannada": "kn-IN",
    "telugu": "te-IN",
    "english": "en-IN",
}

FALLBACK_BY_PLOT = {
    "PLOT-12": "Plot 12 Patil farm, north rows madhe thoda powdery mildew aahe, sulfur spray sangitla aahe, 12 divsat harvest hoil, 4 tonnes Grade A.",
    "PLOT-07": "Plot 07 Deshmukh farm, minor thrips on east edge, neem oil spray advised, harvest in 20 days, 5.5 tonnes Grade A.",
    "PLOT-19": "Plot 19 Murugan farm, fruit fly problem irukku, neem oil spray pannunga, harvest in 18 days, around 6 tonnes Grade A.",
    "PLOT-04": "Plot 04 Reddy farm, leaf curl spotted in block B, imidacloprid spray advised, harvest in 10 days, 3.5 tonnes Grade A.",
    "PLOT-22": "Plot 22 Kulkarni farm, purple blotch mild symptoms, mancozeb spray advised, harvest in 25 days, 8 tonnes Grade A.",
}


def resolve_language_code(language: str) -> str:
    key = (language or "English").strip().lower()
    if key in LANGUAGE_CODE_MAP:
        return LANGUAGE_CODE_MAP[key]
    if "-" in language:
        return language
    return "en-IN"


def is_sarvam_configured() -> bool:
    return bool(os.getenv("SARVAM_API_KEY", "").strip())


async def transcribe_audio_with_fallback(
    audio_bytes: bytes,
    filename: str,
    content_type: Optional[str],
    language: str,
    plot_id: Optional[str],
) -> Tuple[str, str]:
    """
    Calls Sarvam STT (saaras:v4 with agricultural keyterms).
    Uses 'translate' for Indic languages so vernacular speech extracts cleanly into English fields,
    and 'transcribe' for English.
    Returns (transcript_text, provider_name).
    """
    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    model = os.getenv("SARVAM_STT_MODEL", "saaras:v4").strip() or "saaras:v4"
    lang_code = resolve_language_code(language)
    base_mime = (content_type or "audio/wav").split(";")[0].strip() or "audio/wav"
    mode = "transcribe" if lang_code == "en-IN" else "translate"

    if api_key and audio_bytes:
        try:
            timeout = httpx.Timeout(25.0, connect=6.0)
            async with httpx.AsyncClient(timeout=timeout) as client:
                files = {
                    "file": (
                        filename or "inspection.wav",
                        audio_bytes,
                        base_mime,
                    )
                }
                data = {
                    "model": model,
                    "language_code": lang_code,
                    "mode": mode,
                    "prompt": AGRI_KEYTERMS,
                }
                headers = {"api-subscription-key": api_key}
                resp = await client.post(SARVAM_STT_URL, headers=headers, data=data, files=files)
                if resp.status_code < 400:
                    payload = resp.json()
                    transcript = (payload.get("transcript") or "").strip()
                    if transcript:
                        return transcript, f"sarvam/{model}"
                    return "", "sarvam/empty"
                logger.warning("Sarvam STT HTTP %s: %s", resp.status_code, resp.text[:200])
        except Exception as exc:
            logger.warning("Sarvam STT failed, using deterministic fallback: %s", exc)

    if plot_id and plot_id in FALLBACK_BY_PLOT:
        return FALLBACK_BY_PLOT[plot_id], "deterministic"
    if plot_id:
        return (
            f"{plot_id} routine field check, neem oil spray advised, harvest in 18 days, 5 tonnes Grade A.",
            "deterministic",
        )
    return FALLBACK_BY_PLOT["PLOT-12"], "deterministic"
