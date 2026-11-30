from fastapi import APIRouter, BackgroundTasks, HTTPException
from sqlalchemy import select

from ..db import Session
from ..models import Job
from ..jobs import create_job, run_job, serialize_job
from ..services import write_lock


router = APIRouter()


def schedule_job(background_tasks, kind, problem_id=None):
    with write_lock, Session.begin() as session:
        job = create_job(session, kind, problem_id)
        result = serialize_job(job)
    background_tasks.add_task(run_job, job.id)
    return result



@router.post("/api/reindex/bank", status_code=202)
def reindex_bank(background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "bank")



@router.post("/api/reindex/tags", status_code=202)
def reindex_tags(background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "tags")



@router.post("/api/reindex/embeddings", status_code=202)
def reindex_embeddings(background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "embeddings")



@router.post("/api/problems/{problem_id}/reindex", status_code=202)
def reindex_problem(problem_id: int, background_tasks: BackgroundTasks):
    return schedule_job(background_tasks, "problem", problem_id)



@router.get("/api/jobs")
def jobs():
    with Session() as session:
        return [serialize_job(j) for j in session.scalars(select(Job).order_by(Job.created_at.desc()).limit(30))]



@router.get("/api/jobs/{job_id}")
def read_job(job_id: str):
    with Session() as session:
        job = session.get(Job, job_id)
        if not job:
            raise HTTPException(404, "Задание не найдено")
        return serialize_job(job)
