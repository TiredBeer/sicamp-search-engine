from sqlalchemy import func, select, text

from ..config import settings
from ..db import Session
from ..models import FreeTag, Problem, Solution, Tag
from ..providers import embedder


class SystemService:
    @staticmethod
    def health():
        with Session() as session:
            session.execute(text("SELECT 1"))
        return {"status": "ok", "llm_provider": settings.llm_provider, "embedding_provider": settings.embedding_provider,
                "embedding_model": embedder.identity, "semantic_search": settings.embedding_provider != "hash",
                "llm_model": settings.llm_model, "llm_configured": bool(settings.llm_api_key)}

    @staticmethod
    def stats():
        with Session() as session:
            return {name: session.scalar(select(func.count()).select_from(model)) for name, model in
                    [("problems", Problem), ("solutions", Solution), ("tags", Tag), ("pending_tags", FreeTag)]}
