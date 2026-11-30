from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

MrlRiskLevel = Literal["Low", "Medium", "High"]
UserRole = Literal["agronomist", "manager"]


class LoginRequest(BaseModel):
    email: str
    pin: str


class LoginResponse(BaseModel):
    token: str
    role: UserRole
    name: str
    email: str


class RecheckRequest(BaseModel):
    note: Optional[str] = "Verify spray date & pre-harvest interval"


class InspectionStructured(BaseModel):
    plot_id: str
    crop_issue: str
    spray_advised: str
    dosage: str = "Standard label dose"
    growth_stage: str = "Pre-Harvest"
    estimated_harvest_days: int = Field(ge=0, le=365)
    projected_yield_tonnes: float = Field(ge=0.0)
    yield_grade: str = "Grade A"
    mrl_risk: MrlRiskLevel
    mrl_reason: str
    phi_days: int = 0
    phi_reason: str = ""
    safe_export_date: str
    delay_days: int = 0
    farmer_advisory_text: str = ""
    is_ambiguous: bool = False
    ambiguity_field: Optional[str] = None
    ambiguity_warning: Optional[str] = None
    clarification_options: List[float] = Field(default_factory=list)
    transcript: str = ""
    language: str = "English"
    stt_provider: str = "deterministic"
    audio_url: Optional[str] = None


class TextInspectRequest(BaseModel):
    text: str
    language: str = "English"
    plot_id: Optional[str] = None


class VoiceCorrectRequest(BaseModel):
    current_inspection: Dict[str, Any]
    correction_text: str
    language: str = "en"


class InspectionCreate(BaseModel):
    plot_id: str
    crop_issue: str
    spray_advised: str
    dosage: str = "Standard label dose"
    growth_stage: str = "Pre-Harvest"
    estimated_harvest_days: int = Field(ge=0, le=365)
    projected_yield_tonnes: float = Field(ge=0.0)
    yield_grade: str = "Grade A"
    transcript: str = ""
    language: str = "English"
    photo_path: Optional[str] = None
    audio_url: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    simulated_on_site: bool = False
    synced_from_offline: bool = False
    recorded_at: Optional[str] = None
    logged_by: Optional[str] = None


class InspectionRecord(InspectionCreate):
    id: str
    mrl_risk: MrlRiskLevel
    mrl_reason: str
    phi_days: int = 0
    phi_reason: str = ""
    safe_export_date: str
    delay_days: int = 0
    farmer_advisory_text: str = ""
    geo_status: str = "Verified On-Site"
    distance_meters: float = 0.0
    distance_km: float = 0.0
    geo_label: str = "Verified On-Site (85 m)"
    created_at: str


class PlotSummary(BaseModel):
    id: str
    name: str
    farmer: str
    crop: str
    region: str
    survey_no: str
    acreage: float
    area_acres: float
    lat: float
    lng: float
    recheck_requested: bool = False
    recheck_note: Optional[str] = None
    latest_mrl_risk: MrlRiskLevel
    latest_harvest_days: int
    latest_safe_export_date: str
    latest_delay_days: int = 0
    projected_yield_tonnes: float
    inspections: List[InspectionRecord] = Field(default_factory=list)
