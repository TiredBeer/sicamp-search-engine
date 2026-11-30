import hashlib
import json
from threading import Lock

from fastapi import APIRouter, Header, HTTPException, Response
from sqlalchemy import select

from schemas import InternalProblemInput, ManualSolution, ProblemEdit, ProblemInput, TagInput
from ..config import settings
from ..db import Session
from ..models import ImportRecord, Problem, Tag
from ..providers import analyzer, normalize
from ..services import write_lock
from ..services.problems import ProblemsService
from ..services.search import SearchService
from ..services.tags import TagsService


router = APIRouter()
import_lock = Lock()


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



@router.post("/api/problems", status_code=201)
def create_problem(payload: ProblemInput):
    return add_problem(payload)



@router.post("/api/internal/problems", status_code=201,
          responses={200: {"description": "Этот импорт уже выполнен"},
                     409: {"description": "Исходные данные ранее импортированной задачи изменились"}})
def internal_create_problem(payload: InternalProblemInput, response: Response,
                            import_key: str | None = Header(default=None, min_length=1, max_length=200)):
    if import_key is None:
        return add_problem(payload)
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
        return add_problem(payload, import_key, payload_hash)



@router.get("/api/problems/{problem_id}")
def read_problem(problem_id: int):
    with Session() as session:
        return ProblemsService.problem_json(ProblemsService.get_problem(session, problem_id))



@router.put("/api/problems/{problem_id}")
def edit_problem(problem_id: int, payload: ProblemEdit):
    with write_lock, Session.begin() as session:
        problem = ProblemsService.get_problem(session, problem_id)
        problem.title, problem.original_statement, problem.origin = payload.title, payload.statement, payload.origin
        problem.statement_json = {**problem.statement_json, "abstract": payload.abstract}
        SearchService.refresh_search(session, problem)
        return ProblemsService.problem_json(problem)



@router.delete("/api/problems/{problem_id}", status_code=204)
def delete_problem(problem_id: int):
    with write_lock, Session.begin() as session:
        session.delete(ProblemsService.get_problem(session, problem_id))



@router.post("/api/problems/{problem_id}/solutions", status_code=201)
def create_solution(problem_id: int, payload: ManualSolution):
    with write_lock, Session.begin() as session:
        problem = ProblemsService.get_problem(session, problem_id)
        validate_manual_free_tags(session, payload.free_tags)
        ProblemsService.make_solution(session, problem, payload.model_dump(), payload.code, payload.origin)
        SearchService.refresh_search(session, problem)
        return ProblemsService.problem_json(problem)



@router.put("/api/problems/{problem_id}/solutions/{solution_id}")
def edit_solution(problem_id: int, solution_id: int, payload: ManualSolution):
    with write_lock, Session.begin() as session:
        problem, solution = ProblemsService.get_solution(session, problem_id, solution_id)
        validate_manual_free_tags(session, payload.free_tags, solution.data.get("free_tags", []))
        ProblemsService.make_solution(session, problem, payload.model_dump(), payload.code, payload.origin, existing=solution)
        SearchService.refresh_search(session, problem)
        return ProblemsService.problem_json(problem)



def validate_manual_free_tags(session, names, historic=()):
    lookup = TagsService.tag_lookup(session)
    historical = {normalize(t) for t in historic}
    for name in names:
        if normalize(name) in historical:
            continue
        if tag := lookup.get(normalize(name)):
            raise HTTPException(409, f'Тег уже существует. Выберите «{tag.name}» из закрытого списка.')



@router.delete("/api/problems/{problem_id}/solutions/{solution_id}", status_code=204)
def delete_solution(problem_id: int, solution_id: int):
    with write_lock, Session.begin() as session:
        problem, solution = ProblemsService.get_solution(session, problem_id, solution_id)
        problem.solutions.remove(solution)
        session.flush()
        SearchService.refresh_search(session, problem)



@router.post("/api/problems/{problem_id}/solutions/{solution_id}/tags")
def add_solution_tag(problem_id: int, solution_id: int, payload: TagInput):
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
