import json

from ..models import SearchRecord, now
from ..providers import embedder
from .problems import ProblemsService


class SearchService:
    @staticmethod
    def refresh_search(session, problem):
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
