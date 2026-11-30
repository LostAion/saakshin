from typing import List, Literal, Optional
from pydantic import BaseModel, Field

MrlRiskLevel = Literal["Low", "Medium", "High"]


class InspectionStructured(BaseModel):
    plot_id: str
    crop_issue: str
    spray_advised: str
    estimated_harvest_days: int = Field(ge=0, le=365)
    projected_yield_tonnes: float = Field(ge=0.0)
    yield_grade: str = "Grade A"
    mrl_risk: MrlRiskLevel
    mrl_reason: str
    is_ambiguous: bool = False
    ambiguity_field: Optional[str] = None
    ambiguity_warning: Optional[str] = None
    clarification_options: List[float] = Field(default_factory=list)
    transcript: str = ""
    language: str = "English"
    stt_provider: str = "deterministic"


class TextInspectRequest(BaseModel):
    text: str
    language: str = "English"
    plot_id: Optional[str] = None


class InspectionCreate(BaseModel):
    plot_id: str
    crop_issue: str
    spray_advised: str
    estimated_harvest_days: int = Field(ge=0, le=365)
    projected_yield_tonnes: float = Field(ge=0.0)
    yield_grade: str = "Grade A"
    transcript: str = ""
    language: str = "English"
    photo_path: Optional[str] = None
    synced_from_offline: bool = False
    recorded_at: Optional[str] = None


class InspectionRecord(InspectionCreate):
    id: str
    mrl_risk: MrlRiskLevel
    mrl_reason: str
    created_at: str


class PlotSummary(BaseModel):
    id: str
    name: str
    farmer: str
    crop: str
    region: str
    area_acres: float
    latest_mrl_risk: MrlRiskLevel
    latest_harvest_days: int
    projected_yield_tonnes: float
    inspections: List[InspectionRecord] = Field(default_factory=list)
