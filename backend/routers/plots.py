from typing import List
from fastapi import APIRouter

import database
from schemas import PlotSummary

router = APIRouter(prefix="/api", tags=["plots"])


@router.get("/plots", response_model=List[PlotSummary])
def get_plots():
    return database.list_plots()
