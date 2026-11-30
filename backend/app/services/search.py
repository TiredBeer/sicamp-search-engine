import json

from fastapi import HTTPException
from sqlalchemy import case, func, or_, select, text

from ..config import settings
from ..db import Session
from ..models import Problem, SearchRecord, Solution, Tag, now
from ..providers import embedder, normalize, query_enricher, reranker
from .tags import TagsService


class SearchService:
    @staticmethod
    def refresh_search(session, problem):
        from .problems import ProblemsService

        difficulties = [s.data.get("difficulty") for s in problem.solutions if s.data.get("difficulty") is not None]
        problem.difficulty = min(difficulties) if difficulties else None
        problem.updated_at = now()
        solutions = [ProblemsService.solution_json(s, False) for s in problem.solutions]
        for data in solutions:
            data.pop("free_tags", None)
            data.pop("difficulty_reason", None)
        document = json.dumps({"statement": problem.statement_json, "solutions": solutions}, ensure_ascii=False, sort_keys=True)
        vector = embedder.embed(document)
        if problem.search_record:
            problem.search_record.document = document
            problem.search_record.embedding = vector
            problem.search_record.model = embedder.identity
        else:
            problem.search_record = SearchRecord(document=document, embedding=vector, model=embedder.identity)
        session.flush()

    @staticmethod
    def search(q="", tags=(), sort="relevance", difficulty=(), difficulty_min=1, difficulty_max=10, offset=0, limit=20):
        from .problems import ProblemsService

        if difficulty_min > difficulty_max:
            raise HTTPException(422, "Минимальная сложность больше максимальной")
        with Session() as session:
            query = select(Problem)
            if tags:
                lookup = TagsService.tag_lookup(session)
                ids = {lookup[normalize(t)].id for t in tags if normalize(t) in lookup}
                if not ids:
                    return {"items": [], "total": 0, "query": q, "offset": offset, "limit": limit}
                query = query.where(Problem.solutions.any(Solution.tags.any(Tag.id.in_(ids))))
            if difficulty:
                query = query.where(Problem.difficulty.in_(difficulty))
            elif difficulty_min != 1 or difficulty_max != 10:
                query = query.where(Problem.difficulty.between(difficulty_min, difficulty_max))
            raw_query = q.strip()
            processed = query_enricher.process(TagsService.replace_synonyms(session, raw_query))
            matched_tag = TagsService.tag_lookup(session).get(normalize(raw_query)) if raw_query else None
            chronological = (Problem.created_at.asc(), Problem.id.asc()) if sort == "oldest" else (Problem.created_at.desc(), Problem.id.desc())
            scores = {}
            if matched_tag:
                query = query.where(Problem.solutions.any(Solution.tags.any(Tag.id == matched_tag.id)))
                total = session.scalar(select(func.count()).select_from(query.subquery()))
                problems = list(session.scalars(query.order_by(*chronological).offset(offset).limit(limit)))
                scores = {p.id: 1.0 for p in problems}
            elif processed:
                mismatch = session.scalar(select(func.count()).select_from(SearchRecord).where(SearchRecord.model != embedder.identity))
                if mismatch:
                    raise HTTPException(409, "Модель эмбеддингов изменилась. Перестройте поисковый индекс.")
                vector = embedder.embed(processed, query=True)
                session.execute(text("SET LOCAL enable_indexscan = off"))
                distance = SearchRecord.embedding.cosine_distance(vector)
                title_match = func.lower(Problem.title).contains(processed.lower(), autoescape=True)
                text_match = or_(title_match,
                                 func.lower(Problem.original_statement).contains(processed.lower(), autoescape=True),
                                 func.lower(SearchRecord.document).contains(processed.lower(), autoescape=True))
                matches = text_match
                if settings.embedding_provider != "hash":
                    matches = or_(matches, distance <= 1 - settings.search_min_similarity)
                query = query.outerjoin(SearchRecord).where(matches)
                total = session.scalar(select(func.count()).select_from(query.subquery()))
                ordering = (case((title_match, 0), (text_match, 1), else_=2), distance.asc().nulls_last(), Problem.id) if sort == "relevance" else chronological
                rows = session.execute(query.add_columns(distance.label("distance")).order_by(*ordering).offset(offset).limit(limit)).all()
                problems = [row[0] for row in rows]
                scores = {row[0].id: 1 - float(row[1]) if row[1] is not None else None for row in rows}
            else:
                total = session.scalar(select(func.count()).select_from(query.subquery()))
                problems = list(session.scalars(query.order_by(*chronological).offset(offset).limit(limit)))
            items = [{**ProblemsService.problem_json(p, False), "score": scores.get(p.id)} for p in problems]
            return {"items": reranker.process(items), "total": total, "query": processed, "offset": offset, "limit": limit}
