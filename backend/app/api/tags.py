from fastapi import APIRouter

from ..services.tags import TagsService


router = APIRouter()


@router.get("/api/tags")
def tags():
    return TagsService.tags()



@router.get("/api/tags/pending")
def pending_tags():
    return TagsService.pending_tags()
