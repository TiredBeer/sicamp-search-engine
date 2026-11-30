from contextlib import asynccontextmanager
import hashlib
import json
from threading import Lock
from typing import Annotated, Literal

from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import Field
from sqlalchemy import case, func, or_, select, text, update

from .config import settings
from .db import FreeTag, ImportRecord, Job, Problem, SearchRecord, Session, Solution, Tag, init_db
from .jobs import create_job, run_job, serialize_job
from .providers import analyzer, embedder, normalize, query_enricher, reranker
from schemas import InternalProblemInput, ManualSolution, ProblemEdit, ProblemInput, TagInput
from .seed import seed_demo
from .services import (attach_analysis, get_problem, get_solution, make_solution, problem_json,
                       refresh_search, replace_synonyms, seed_tags, solution_json, tag_lookup,
                       validate_analysis, write_lock)


@asynccontextmanager
async def lifespan(app):
    init_db()
    with write_lock, Session.begin() as session:
        seed_tags(session)
        session.execute(update(Job).where(Job.status.in_(["pending", "running"])).values(status="failed", error="Сервер перезапущен. Запустите переиндексацию повторно."))
        if settings.seed_demo and session.scalar(select(func.count()).select_from(Problem)) == 0:
            seed_demo(session)
    yield


app = FastAPI(title="LKL · Поиск задач", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])


@app.get("/api/health")
def health():
    with Session() as session:
        session.execute(text("SELECT 1"))
    return {"status": "ok", "llm_provider": settings.llm_provider, "embedding_provider": settings.embedding_provider,
            "embedding_model": embedder.identity, "semantic_search": settings.embedding_provider != "hash",
            "llm_model": settings.llm_model, "llm_configured": bool(settings.llm_api_key)}


@app.get("/api/stats")
def stats():
    with Session() as session:
        return {name: session.scalar(select(func.count()).select_from(model)) for name, model in
                [("problems", Problem), ("solutions", Solution), ("tags", Tag), ("pending_tags", FreeTag)]}


@app.get("/api/tags")
def tags():
    with Session() as session:
        return [{"id": t.id, "name": t.name, "synonyms": t.synonyms} for t in session.scalars(select(Tag).order_by(Tag.name))]


@app.get("/api/tags/pending")
def pending_tags():
    with Session() as session:
        return [{"id": t.id, "name": t.name} for t in session.scalars(select(FreeTag).order_by(FreeTag.id))]


@app.get("/api/problems")
def search(q: str = Query(default="", max_length=4000), tags: list[str] = Query(default=[]),
           sort: Literal["relevance", "newest", "oldest"] = "relevance",
           difficulty: list[Annotated[int, Field(ge=1, le=10)]] = Query(default=[]),
           difficulty_min: int = Query(default=1, ge=1, le=10),
           difficulty_max: int = Query(default=10, ge=1, le=10),
           offset: int = Query(default=0, ge=0), limit: int = Query(default=20, ge=1, le=100)):
    if difficulty_min > difficulty_max:
        raise HTTPException(422, "Минимальная сложность больше максимальной")
    with Session() as session:
        query = select(Problem)
        if tags:
            lookup = tag_lookup(session)
            ids = {lookup[normalize(t)].id for t in tags if normalize(t) in lookup}
            if not ids:
                return {"items": [], "total": 0, "query": q, "offset": offset, "limit": limit}
            query = query.where(Problem.solutions.any(Solution.tags.any(Tag.id.in_(ids))))
        if difficulty:
            query = query.where(Problem.difficulty.in_(difficulty))
        elif difficulty_min != 1 or difficulty_max != 10:
            query = query.where(Problem.difficulty.between(difficulty_min, difficulty_max))
        raw_query = q.strip()
        processed = query_enricher.process(replace_synonyms(session, raw_query))
        matched_tag = tag_lookup(session).get(normalize(raw_query)) if raw_query else None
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
        items = [{**problem_json(p, False), "score": scores.get(p.id)} for p in problems]
        return {"items": reranker.process(items), "total": total, "query": processed, "offset": offset, "limit": limit}


def add_problem(payload, import_key=None, payload_hash=None):
    inputs = [s.model_dump() for s in payload.solutions]
    with Session() as session:
        closed = [t.name for t in session.scalars(select(Tag))]
    analysis = analyzer.analyze(payload.title, payload.statement, inputs, closed)
    validate_analysis(analysis, inputs)
    if import_key and any(s.difficulty is None or not s.complexity.time.strip()
                          or not s.complexity.memory.strip() for s in analysis.solutions):
        raise HTTPException(502, "LLM не указала сложность или асимптотику решения. Импорт не сохранён.")
    if payload.abstract is not None:
        analysis.statement.abstract = payload.abstract
    with write_lock, Session.begin() as session:
        problem = Problem(title=payload.title, original_statement=payload.statement, origin=payload.origin, statement_json=analysis.statement.model_dump())
        session.add(problem)
        session.flush()
        attach_analysis(session, problem, analysis, inputs)
        refresh_search(session, problem)
        if import_key:
            session.add(ImportRecord(key=import_key, payload_hash=payload_hash, problem_id=problem.id))
        return problem_json(problem)


@app.post("/api/problems", status_code=201)
def create_problem(payload: ProblemInput):
    return add_problem(payload)


import_lock = Lock()


@app.post("/api/internal/problems", status_code=201,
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
                return problem_json(get_problem(session, record.problem_id))
        if settings.llm_provider != "gateway" or not settings.llm_api_key:
            raise HTTPException(503, "Для импорта с анализом решений настройте LLM Gateway и ключ.")
        return add_problem(payload, import_key, payload_hash)


@app.get("/api/problems/{problem_id}")
def read_problem(problem_id: int):
    with Session() as session:
        return problem_json(get_problem(session, problem_id))


@app.put("/api/problems/{problem_id}")
def edit_problem(problem_id: int, payload: ProblemEdit):
    with write_lock, Session.begin() as session:
        problem = get_problem(session, problem_id)
        problem.title, problem.original_statement, problem.origin = payload.title, payload.statement, payload.origin
        problem.statement_json = {**problem.statement_json, "abstract": payload.abstract}
        refresh_search(session, problem)
        return problem_json(problem)


@app.delete("/api/problems/{problem_id}", status_code=204)
def delete_problem(problem_id: int):
    with write_lock, Session.begin() as session:
        session.delete(get_problem(session, problem_id))


@app.post("/api/problems/{problem_id}/solutions", status_code=201)
def create_solution(problem_id: int, payload: ManualSolution):
    with write_lock, Session.begin() as session:
        problem = get_problem(session, problem_id)
        validate_manual_free_tags(session, payload.free_tags)
        make_solution(session, problem, payload.model_dump(), payload.code, payload.origin)
        refresh_search(session, problem)
        return problem_json(problem)


@app.put("/api/problems/{problem_id}/solutions/{solution_id}")
def edit_solution(problem_id: int, solution_id: int, payload: ManualSolution):
    with write_lock, Session.begin() as session:
        problem, solution = get_solution(session, problem_id, solution_id)
        validate_manual_free_tags(session, payload.free_tags, solution.data.get("free_tags", []))
        make_solution(session, problem, payload.model_dump(), payload.code, payload.origin, existing=solution)
        refresh_search(session, problem)
        return problem_json(problem)


def validate_manual_free_tags(session, names, historic=()):
    lookup = tag_lookup(session)
    historical = {normalize(t) for t in historic}
    for name in names:
        if normalize(name) in historical:
            continue
        if tag := lookup.get(normalize(name)):
            raise HTTPException(409, f'Тег уже существует. Выберите «{tag.name}» из закрытого списка.')


@app.delete("/api/problems/{problem_id}/solutions/{solution_id}", status_code=204)
def delete_solution(problem_id: int, solution_id: int):
    with write_lock, Session.begin() as session:
        problem, solution = get_solution(session, problem_id, solution_id)
        problem.solutions.remove(solution)
        session.flush()
        refresh_search(session, problem)


@app.post("/api/problems/{problem_id}/solutions/{solution_id}/tags")
def add_solution_tag(problem_id: int, solution_id: int, payload: TagInput):
    with write_lock, Session.begin() as session:
        problem, solution = get_solution(session, problem_id, solution_id)
        tag = tag_lookup(session).get(normalize(payload.name))
        if payload.kind == "free" and tag:
            raise HTTPException(409, f'Тег уже существует. Выберите «{tag.name}» из закрытого списка.')
        if payload.kind == "closed" and not tag:
            raise HTTPException(404, "Тег отсутствует в закрытом списке")
        data = solution_json(solution, False)
        key = "tags" if payload.kind == "closed" else "free_tags"
        name = tag.name if tag else payload.name
        if normalize(name) not in {normalize(t) for t in data[key]}:
            data[key] = [*data[key], name]
        make_solution(session, problem, data, solution.code, solution.origin, existing=solution)
        refresh_search(session, problem)
        return problem_json(problem)


def schedule_job(background_tasks, kind, problem_id=None):
    with write_lock, Session.begin() as session:
        job = create_job(session, kind, problem_id)
        result = serialize_job(job)
    background_tasks.add_task(run_job, job.id)
    return result


@app.post("/api/reindex/bank", status_code=202)
def reindex_bank(background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "bank")


@app.post("/api/reindex/tags", status_code=202)
def reindex_tags(background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "tags")


@app.post("/api/reindex/embeddings", status_code=202)
def reindex_embeddings(background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "embeddings")


@app.post("/api/problems/{problem_id}/reindex", status_code=202)
def reindex_problem(problem_id: int, background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "problem", problem_id)


@app.get("/api/jobs")
def jobs():
    with Session() as session:
        return [serialize_job(j) for j in session.scalars(select(Job).order_by(Job.created_at.desc()).limit(30))]


@app.get("/api/jobs/{job_id}")
def read_job(job_id: str):
    with Session() as session:
        job = session.get(Job, job_id)
        if not job:
            raise HTTPException(404, "Задание не найдено")
        return serialize_job(job)
