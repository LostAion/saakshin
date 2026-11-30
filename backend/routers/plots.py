from typing import List
from fastapi import APIRouter

from schemas import PlotSummary
from store import store

router = APIRouter(prefix="/api", tags=["plots"])


@router.get("/plots", response_model=List[PlotSummary])
def get_plots():
    return store.list_plots()
