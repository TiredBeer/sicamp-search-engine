from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select, update

from .api import jobs, problems, search, system, tags
from .config import settings
from .db import Session, init_db
from .models import Job, Problem
from .seed import seed_demo
from .services import write_lock
from .services.tags import TagsService


@asynccontextmanager
async def lifespan(app):
    init_db()
    with write_lock, Session.begin() as session:
        TagsService.seed_tags(session)
        session.execute(update(Job).where(Job.status.in_(["pending", "running"])).values(status="failed", error="Сервер перезапущен. Запустите переиндексацию повторно."))
        if settings.seed_demo and session.scalar(select(func.count()).select_from(Problem)) == 0:
            seed_demo(session)
    yield


app = FastAPI(title="LKL · Поиск задач", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])

app.include_router(system.router)
app.include_router(tags.router)
app.include_router(search.router)
app.include_router(problems.router)
app.include_router(jobs.router)
