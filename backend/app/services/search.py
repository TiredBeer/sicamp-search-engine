import json

from fastapi import HTTPException
from sqlalchemy import func, or_, select, text

from ..config import settings
from ..db import Session
from ..models import Problem, SearchRecord, Solution, Tag, now, solution_tags
from ..providers import embedder, normalize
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
            raw_query = q.strip()
            lookup = TagsService.tag_lookup(session) if tags or raw_query else {}
            if tags:
                ids = {lookup[normalize(t)].id for t in tags if normalize(t) in lookup}
                if not ids:
                    return {"items": [], "total": 0, "query": q, "offset": offset, "limit": limit}
                query = query.where(Problem.solutions.any(Solution.tags.any(Tag.id.in_(ids))))
            if difficulty:
                query = query.where(Problem.difficulty.in_(difficulty))
            elif difficulty_min != 1 or difficulty_max != 10:
                query = query.where(Problem.difficulty.between(difficulty_min, difficulty_max))
            matched_tags = TagsService.match_tags(lookup, raw_query)
            title = func.lower(Problem.title)
            exact_title = or_(title == raw_query.lower(), title.endswith(". " + raw_query.lower(), autoescape=True))
            title_words = func.to_tsvector("russian", Problem.title)
            if matched_tags and normalize(raw_query) not in lookup:
                short_title = func.regexp_replace(Problem.title, r"^.*?\.\s+", "")
                terms = func.to_tsvector("russian", raw_query)
                same_words = (func.length(terms) > 0) & terms.in_([title_words, func.to_tsvector("russian", short_title)])
                has_title = select(Problem.id).where(or_(exact_title, same_words)).exists()
                has_tasks = select(solution_tags).where(solution_tags.c.tag_id.in_([t.id for t in matched_tags])).exists()
                if session.scalar(select(or_(has_title, ~has_tasks))):
                    matched_tags = []
            title_match = or_(exact_title, title_words.bool_op("@@")(func.phraseto_tsquery("russian", raw_query)))
            processed = ", ".join(tag.name for tag in matched_tags) or raw_query
            ordering = (Problem.created_at.asc(), Problem.id.asc()) if sort == "oldest" else (Problem.created_at.desc(), Problem.id.desc())
            scores = {}
            distance = None
            if any(c.isalnum() for c in raw_query):
                mismatch = select(SearchRecord.problem_id).where(SearchRecord.model != embedder.identity).exists()
                if session.scalar(select(mismatch)):
                    raise HTTPException(409, "Модель эмбеддингов изменилась. Перестройте поисковый индекс.")
                vector = embedder.embed(raw_query, query=True)
                session.execute(text("SET LOCAL enable_indexscan = off"))
                distance = SearchRecord.embedding.cosine_distance(vector)
                query = query.outerjoin(SearchRecord)
            elif processed and not matched_tags:
                return {"items": [], "total": 0, "query": processed, "offset": offset, "limit": limit}
            if matched_tags:
                tag_ids = [tag.id for tag in matched_tags]
                query = query.where(Problem.solutions.any(Solution.tags.any(Tag.id.in_(tag_ids))))
            elif processed and settings.embedding_provider == "hash":
                query = query.where(or_(
                    title_match,
                    title.contains(processed.lower(), autoescape=True),
                    func.lower(Problem.original_statement).contains(processed.lower(), autoescape=True),
                    func.lower(SearchRecord.document).contains(processed.lower(), autoescape=True),
                ))
            elif processed:
                query = query.where(or_(title_match, distance <= 1 - settings.search_min_similarity))
            total = session.scalar(select(func.count()).select_from(query.subquery()))
            if distance is not None:
                if sort == "relevance":
                    ordering = (distance.asc().nulls_last(), Problem.id)
                rows = session.execute(query.add_columns(distance.label("distance")).order_by(*ordering).offset(offset).limit(limit)).all()
                problems = [row[0] for row in rows]
                scores = {row[0].id: 1 - float(row[1]) if row[1] is not None else None for row in rows}
            else:
                problems = list(session.scalars(query.order_by(*ordering).offset(offset).limit(limit)))
            items = [{**ProblemsService.problem_json(p, False), "score": scores.get(p.id)} for p in problems]
            return {"items": items, "total": total, "query": processed, "offset": offset, "limit": limit}
