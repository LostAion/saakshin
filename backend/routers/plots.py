from typing import Dict, List

from fastapi import APIRouter, Depends

import database
from schemas import PlotSummary
from services.security import get_current_user

router = APIRouter(prefix="/api", tags=["plots"])


@router.get("/plots", response_model=List[PlotSummary])
def get_plots(_user: Dict = Depends(get_current_user)):
    return database.list_plots()
