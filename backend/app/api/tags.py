from fastapi import APIRouter
from sqlalchemy import select

from ..db import Session
from ..models import FreeTag, Tag


router = APIRouter()


@router.get("/api/tags")
def tags():
    with Session() as session:
        return [{"id": t.id, "name": t.name, "synonyms": t.synonyms} for t in session.scalars(select(Tag).order_by(Tag.name))]



@router.get("/api/tags/pending")
def pending_tags():
    with Session() as session:
        return [{"id": t.id, "name": t.name} for t in session.scalars(select(FreeTag).order_by(FreeTag.id))]
