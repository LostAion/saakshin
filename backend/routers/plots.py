from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException

import database
from schemas import PlotCreate, PlotSummary
from services.risk_engine import list_phi_chemicals
from services.security import get_current_user

router = APIRouter(prefix="/api", tags=["plots"])


@router.get("/plots", response_model=List[PlotSummary])
def get_plots(_user: Dict = Depends(get_current_user)):
    return database.list_plots()


@router.post("/plots", response_model=PlotSummary, status_code=201)
def add_plot(payload: PlotCreate, _user: Dict = Depends(get_current_user)):
    try:
        return database.create_plot(payload)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.get("/phi-chemicals")
def get_phi_chemicals(_user: Dict = Depends(get_current_user)) -> List[Dict[str, Any]]:
    return list_phi_chemicals()
