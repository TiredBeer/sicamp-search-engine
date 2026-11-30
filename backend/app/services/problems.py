import hashlib
import json
from datetime import timezone
from threading import Lock

from fastapi import HTTPException
from sqlalchemy import select

from schemas import SolutionData
from ..config import settings
from ..db import Session
from ..models import ImportRecord, Problem, Solution, Tag
from ..providers import analyzer, normalize
from . import write_lock
from .search import SearchService
from .tags import TagsService


import_lock = Lock()


class ProblemsService:
    @staticmethod
    def make_solution(session, problem, data, code=None, origin="", existing=None):
        data = SolutionData.model_validate(data).model_dump()
        lookup = TagsService.tag_lookup(session)
        closed = {}
        free = {}
        for name in data["tags"]:
            if tag := lookup.get(normalize(name)):
                closed[tag.id] = tag
            else:
                free.setdefault(normalize(name), name)
                TagsService.add_pending(session, name)
        for name in data["free_tags"]:
            if normalize(name) not in lookup:
                free.setdefault(normalize(name), name)
                TagsService.add_pending(session, name)
        historical = {normalize(n): n for n in data["free_tags"]}
        historical.update(free)
        data["tags"] = [t.name for t in closed.values()]
        data["free_tags"] = list(historical.values())
        solution = existing or Solution()
        solution.data, solution.code, solution.origin, solution.tags = data, code, origin, list(closed.values())
        if existing is None:
            problem.solutions.append(solution)
            session.add(solution)
        session.flush()
        return solution

    @staticmethod
    def solution_json(solution, include_code=True):
        data = {**solution.data, "tags": [t.name for t in solution.tags]}
        if include_code:
            return {"id": solution.id, **data, "code": solution.code, "origin": solution.origin}
        return data

    @staticmethod
    def problem_json(problem, detail=True):
        tags = sorted({t.name for s in problem.solutions for t in s.tags}, key=str.casefold)
        result = {
            "id": problem.id, "title": problem.title, "origin": problem.origin,
            "abstract": problem.statement_json.get("abstract", ""),
            "difficulty": problem.difficulty, "tags": tags,
            "solution_count": len(problem.solutions),
            "llm_solution_count": sum(s.data.get("source") == "llm" for s in problem.solutions),
            "created_at": problem.created_at.astimezone(timezone.utc).isoformat(), "updated_at": problem.updated_at.astimezone(timezone.utc).isoformat(),
        }
        if detail:
            result.update(statement=problem.original_statement, solutions=[ProblemsService.solution_json(s) for s in problem.solutions],
                          analysis={"statement": problem.statement_json, "solutions": [ProblemsService.solution_json(s, False) for s in problem.solutions]})
        return result

    @staticmethod
    def get_problem(session, problem_id):
        problem = session.get(Problem, problem_id)
        if not problem:
            raise HTTPException(404, "Задача не найдена")
        return problem

    @staticmethod
    def get_solution(session, problem_id, solution_id):
        problem = ProblemsService.get_problem(session, problem_id)
        solution = next((s for s in problem.solutions if s.id == solution_id), None)
        if not solution:
            raise HTTPException(404, "Решение не найдено")
        return problem, solution

    @staticmethod
    def signature(data):
        return (tuple(sorted({normalize(t) for t in data.get("tags", [])})),
                data.get("complexity", {}).get("time", ""), data.get("complexity", {}).get("memory", ""))

    @staticmethod
    def validate_analysis(analysis, inputs):
        if analysis.statement.image_required:
            raise HTTPException(422, "Для понимания задачи требуется изображение. Задача не сохранена.")
        if any(s.get("code") for s in inputs[len(analysis.solutions):]):
            raise HTTPException(502, "Не удалось сохранить соответствие решений и исходного кода")

    @staticmethod
    def attach_analysis(session, problem, analysis, inputs):
        ProblemsService.validate_analysis(analysis, inputs)
        for i, data in enumerate(analysis.solutions):
            source = inputs[i] if i < len(inputs) else {}
            payload = data.model_dump()
            if source.get("code"):
                payload.update(source="code", trusted=source.get("trusted", False))
            else:
                payload.update(source="llm", trusted=False)
            ProblemsService.make_solution(session, problem, payload, source.get("code"), source.get("origin", ""))

    @staticmethod
    def add_problem(payload, import_key=None, payload_hash=None):
        inputs = [s.model_dump() for s in payload.solutions]
        with Session() as session:
            closed = [t.name for t in session.scalars(select(Tag))]
        analysis = analyzer.analyze(payload.title, payload.statement, inputs, closed)
        ProblemsService.validate_analysis(analysis, inputs)
        if import_key and any(s.difficulty is None or not s.complexity.time.strip()
                              or not s.complexity.memory.strip() for s in analysis.solutions):
            raise HTTPException(502, "LLM не указала сложность или асимптотику решения. Импорт не сохранён.")
        if payload.abstract is not None:
            analysis.statement.abstract = payload.abstract
        with write_lock, Session.begin() as session:
            problem = Problem(title=payload.title, original_statement=payload.statement, origin=payload.origin, statement_json=analysis.statement.model_dump())
            session.add(problem)
            session.flush()
            ProblemsService.attach_analysis(session, problem, analysis, inputs)
            SearchService.refresh_search(session, problem)
            if import_key:
                session.add(ImportRecord(key=import_key, payload_hash=payload_hash, problem_id=problem.id))
            return ProblemsService.problem_json(problem)

    @staticmethod
    def create_problem(payload):
        return ProblemsService.add_problem(payload)

    @staticmethod
    def internal_create_problem(payload, response, import_key=None):
        if import_key is None:
            return ProblemsService.add_problem(payload)
        payload_hash = hashlib.sha256(json.dumps(payload.model_dump(), sort_keys=True,
                                                ensure_ascii=False).encode("utf-8")).hexdigest()
        with import_lock:
            with Session() as session:
                record = session.get(ImportRecord, import_key)
                if record:
                    if record.payload_hash != payload_hash:
                        raise HTTPException(409, "Эта задача уже импортирована с другими исходными данными. Измените существующую задачу через интерфейс.")
                    response.status_code = 200
                    return ProblemsService.problem_json(ProblemsService.get_problem(session, record.problem_id))
            if settings.llm_provider != "gateway" or not settings.llm_api_key:
                raise HTTPException(503, "Для импорта с анализом решений настройте LLM Gateway и ключ.")
            return ProblemsService.add_problem(payload, import_key, payload_hash)

    @staticmethod
    def read_problem(problem_id):
        with Session() as session:
            return ProblemsService.problem_json(ProblemsService.get_problem(session, problem_id))

    @staticmethod
    def edit_problem(problem_id, payload):
        with write_lock, Session.begin() as session:
            problem = ProblemsService.get_problem(session, problem_id)
            problem.title, problem.original_statement, problem.origin = payload.title, payload.statement, payload.origin
            problem.statement_json = {**problem.statement_json, "abstract": payload.abstract}
            SearchService.refresh_search(session, problem)
            return ProblemsService.problem_json(problem)

    @staticmethod
    def delete_problem(problem_id):
        with write_lock, Session.begin() as session:
            session.delete(ProblemsService.get_problem(session, problem_id))

    @staticmethod
    def create_solution(problem_id, payload):
        with write_lock, Session.begin() as session:
            problem = ProblemsService.get_problem(session, problem_id)
            ProblemsService.validate_manual_free_tags(session, payload.free_tags)
            ProblemsService.make_solution(session, problem, payload.model_dump(), payload.code, payload.origin)
            SearchService.refresh_search(session, problem)
            return ProblemsService.problem_json(problem)

    @staticmethod
    def edit_solution(problem_id, solution_id, payload):
        with write_lock, Session.begin() as session:
            problem, solution = ProblemsService.get_solution(session, problem_id, solution_id)
            ProblemsService.validate_manual_free_tags(session, payload.free_tags, solution.data.get("free_tags", []))
            ProblemsService.make_solution(session, problem, payload.model_dump(), payload.code, payload.origin, existing=solution)
            SearchService.refresh_search(session, problem)
            return ProblemsService.problem_json(problem)

    @staticmethod
    def validate_manual_free_tags(session, names, historic=()):
        lookup = TagsService.tag_lookup(session)
        historical = {normalize(t) for t in historic}
        for name in names:
            if normalize(name) in historical:
                continue
            if tag := lookup.get(normalize(name)):
                raise HTTPException(409, f'Тег уже существует. Выберите «{tag.name}» из закрытого списка.')

    @staticmethod
    def delete_solution(problem_id, solution_id):
        with write_lock, Session.begin() as session:
            problem, solution = ProblemsService.get_solution(session, problem_id, solution_id)
            problem.solutions.remove(solution)
            session.flush()
            SearchService.refresh_search(session, problem)

    @staticmethod
    def add_solution_tag(problem_id, solution_id, payload):
        with write_lock, Session.begin() as session:
            problem, solution = ProblemsService.get_solution(session, problem_id, solution_id)
            tag = TagsService.tag_lookup(session).get(normalize(payload.name))
            if payload.kind == "free" and tag:
                raise HTTPException(409, f'Тег уже существует. Выберите «{tag.name}» из закрытого списка.')
            if payload.kind == "closed" and not tag:
                raise HTTPException(404, "Тег отсутствует в закрытом списке")
            data = ProblemsService.solution_json(solution, False)
            key = "tags" if payload.kind == "closed" else "free_tags"
            name = tag.name if tag else payload.name
            if normalize(name) not in {normalize(t) for t in data[key]}:
                data[key] = [*data[key], name]
            ProblemsService.make_solution(session, problem, data, solution.code, solution.origin, existing=solution)
            SearchService.refresh_search(session, problem)
            return ProblemsService.problem_json(problem)
