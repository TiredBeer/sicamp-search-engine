from fastapi import APIRouter

from ..services.system import SystemService


router = APIRouter()


@router.get("/api/health")
def health():
    return SystemService.health()



@router.get("/api/stats")
def stats():
    return SystemService.stats()
