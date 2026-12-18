from typing import Annotated, Literal

from fastapi import APIRouter, Query
from pydantic import Field
from ..services.search import SearchService


router = APIRouter()


@router.get("/api/problems")
def search(q: str = Query(default="", max_length=4000), tags: list[str] = Query(default=[]),
           sort: Literal["relevance", "newest", "oldest"] = "relevance",
           difficulty: list[Annotated[int, Field(ge=1, le=10)]] = Query(default=[]),
           difficulty_min: int = Query(default=1, ge=1, le=10),
           difficulty_max: int = Query(default=10, ge=1, le=10),
           offset: int = Query(default=0, ge=0), limit: int = Query(default=20, ge=1, le=100),
           excluded_tags: list[str] = Query(default=[]), ignored_tags: list[str] = Query(default=[]),
           excluded_difficulty: list[Annotated[int, Field(ge=1, le=10)]] = Query(default=[]),
           detect_tags: bool = True):
    return SearchService.search(q, tags, sort, difficulty, difficulty_min, difficulty_max, offset, limit,
                                excluded_tags, ignored_tags, excluded_difficulty, detect_tags)
