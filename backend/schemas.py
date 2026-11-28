from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

MrlRiskLevel = Literal["Low", "Medium", "High"]
UserRole = Literal["agronomist", "manager"]


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    pin: str = Field(min_length=4, max_length=32)


class LoginResponse(BaseModel):
    token: str
    role: UserRole
    name: str
    email: str


class UserInfoResponse(BaseModel):
    id: str
    role: UserRole
    name: str
    email: str


class RecheckRequest(BaseModel):
    note: Optional[str] = Field(
        default="Verify spray date & pre-harvest interval",
        max_length=500,
    )


class InspectionStructured(BaseModel):
    plot_id: str
    crop_issue: str
    spray_advised: str
    dosage: str = "Standard label dose"
    growth_stage: str = "Pre-Harvest"
    estimated_harvest_days: int = Field(ge=0, le=365)
    projected_yield_tonnes: float = Field(ge=0.0, le=10000.0)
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
    text: str = Field(min_length=1, max_length=5000)
    language: str = Field(default="English", max_length=40)
    plot_id: Optional[str] = Field(default=None, max_length=64)


class VoiceCorrectRequest(BaseModel):
    current_inspection: Dict[str, Any]
    correction_text: str = Field(min_length=1, max_length=2000)
    language: str = Field(default="en", max_length=40)


class InspectionCreate(BaseModel):
    plot_id: str = Field(min_length=1, max_length=64)
    crop_issue: str = Field(min_length=1, max_length=200)
    spray_advised: str = Field(min_length=1, max_length=200)
    dosage: str = Field(default="Standard label dose", max_length=100)
    growth_stage: str = Field(default="Pre-Harvest", max_length=100)
    estimated_harvest_days: int = Field(ge=0, le=365)
    projected_yield_tonnes: float = Field(ge=0.0, le=10000.0)
    yield_grade: str = Field(default="Grade A", max_length=40)
    transcript: str = Field(default="", max_length=5000)
    language: str = Field(default="English", max_length=40)
    photo_path: Optional[str] = Field(default=None, max_length=500)
    audio_url: Optional[str] = Field(default=None, max_length=500)
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lng: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    simulated_on_site: bool = False
    synced_from_offline: bool = False
    recorded_at: Optional[str] = Field(default=None, max_length=64)
    logged_by: Optional[str] = Field(default=None, max_length=120)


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


class PlotCreate(BaseModel):
    id: Optional[str] = Field(default=None, max_length=32)
    name: str = Field(min_length=2, max_length=120)
    farmer: str = Field(min_length=2, max_length=120)
    farmer_phone: str = Field(default="", max_length=24)
    crop: str = Field(min_length=2, max_length=120)
    region: str = Field(min_length=2, max_length=120)
    survey_no: str = Field(default="Survey 1/A", max_length=64)
    acreage: float = Field(default=3.0, gt=0.0, le=10000.0)
    lat: float = Field(ge=-90.0, le=90.0)
    lng: float = Field(ge=-180.0, le=180.0)


class PlotSummary(BaseModel):
    id: str
    name: str
    farmer: str
    farmer_phone: str = ""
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
