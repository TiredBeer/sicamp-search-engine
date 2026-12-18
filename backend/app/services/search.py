import json

from fastapi import HTTPException
from sqlalchemy import func, or_, select, text

from ..config import settings
from ..db import Session
from ..models import Problem, SearchRecord, Solution, Tag, now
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
    def search(q="", tags=(), sort="relevance", difficulty=(), difficulty_min=1, difficulty_max=10, offset=0, limit=20,
               excluded_tags=(), ignored_tags=(), excluded_difficulty=(), detect_tags=True):
        from .problems import ProblemsService

        if difficulty_min > difficulty_max:
            raise HTTPException(422, "Минимальная сложность больше максимальной")
        with Session() as session:
            query = select(Problem)
            raw_query = q.strip()
            lookup = TagsService.tag_lookup(session) if tags or excluded_tags or (detect_tags and raw_query) else {}
            required_ids = {lookup[normalize(t)].id for t in tags if normalize(t) in lookup}
            excluded_ids = {lookup[normalize(t)].id for t in excluded_tags if normalize(t) in lookup}
            ignored_ids = {lookup[normalize(t)].id for t in ignored_tags if normalize(t) in lookup}
            matched_tags = [tag for tag in TagsService.match_tags(lookup, raw_query)
                            if tag.id not in excluded_ids | ignored_ids] if detect_tags else []
            required_ids.update(tag.id for tag in matched_tags)
            processed = ", ".join(tag.name for tag in matched_tags) or raw_query
            result = {"query": processed, "matched_tags": [tag.name for tag in matched_tags], "offset": offset, "limit": limit}
            if any(normalize(t) not in lookup for t in tags):
                return {**result, "items": [], "total": 0}
            for tag_id in required_ids:
                query = query.where(Problem.solutions.any(Solution.tags.any(Tag.id == tag_id)))
            if excluded_ids:
                query = query.where(~Problem.solutions.any(Solution.tags.any(Tag.id.in_(excluded_ids))))
            if difficulty:
                query = query.where(Problem.difficulty.in_(difficulty))
            elif difficulty_min != 1 or difficulty_max != 10:
                query = query.where(Problem.difficulty.between(difficulty_min, difficulty_max))
            if excluded_difficulty:
                query = query.where(or_(Problem.difficulty.is_(None), Problem.difficulty.not_in(excluded_difficulty)))
            ordering = (Problem.created_at.asc(), Problem.id.asc()) if sort == "oldest" else (Problem.created_at.desc(), Problem.id.desc())
            scores = {}
            distance = None
            fallback_query = None
            if any(c.isalnum() for c in raw_query):
                mismatch = select(SearchRecord.problem_id).where(SearchRecord.model != embedder.identity).exists()
                if session.scalar(select(mismatch)):
                    raise HTTPException(409, "Модель эмбеддингов изменилась. Перестройте поисковый индекс.")
                vector = embedder.embed(raw_query, query=True)
                session.execute(text("SET LOCAL enable_indexscan = off"))
                distance = SearchRecord.embedding.cosine_distance(vector)
                query = query.join(SearchRecord)
                terms = func.plainto_tsquery("russian", raw_query)
                phrase = func.phraseto_tsquery("russian", raw_query)
                title_vector = func.to_tsvector("russian", Problem.title)
                title_phrase = title_vector.bool_op("@@")(phrase)
                title_all = title_vector.bool_op("@@")(terms)
                title_words = func.tsvector_to_array(title_vector)
                query_words = func.tsvector_to_array(func.to_tsvector("russian", raw_query))
                title_match = title_words.bool_op("&&")(query_words)
                statement_match = func.to_tsvector("russian", Problem.original_statement).bool_op("@@")(terms)
                text_match = or_(title_match, statement_match)
                if not matched_tags:
                    if settings.embedding_provider == "hash":
                        query = query.where(or_(
                            text_match,
                            func.lower(SearchRecord.document).contains(raw_query.lower(), autoescape=True),
                        ))
                    else:
                        if settings.search_min_similarity > 0.80:
                            fallback_query = query.where(or_(text_match, distance <= 1 - 0.80))
                        query = query.where(or_(text_match, distance <= 1 - settings.search_min_similarity))
                if sort == "relevance":
                    ordering = (title_phrase.desc(), title_all.desc(), title_match.desc(), statement_match.desc(), distance.asc().nulls_last(), Problem.id)
            elif raw_query:
                return {**result, "items": [], "total": 0}
            total = session.scalar(select(func.count()).select_from(query.subquery()))
            if total == 0 and fallback_query is not None:
                query = fallback_query
                total = session.scalar(select(func.count()).select_from(query.subquery()))
            if distance is not None:
                rows = session.execute(query.add_columns(distance.label("distance")).order_by(*ordering).offset(offset).limit(limit)).all()
                problems = [row[0] for row in rows]
                scores = {row[0].id: 1 - float(row[1]) if row[1] is not None else None for row in rows}
            else:
                problems = list(session.scalars(query.order_by(*ordering).offset(offset).limit(limit)))
            items = [{**ProblemsService.problem_json(p, False), "score": scores.get(p.id)} for p in problems]
            return {**result, "items": items, "total": total}
