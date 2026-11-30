import argparse

from sqlalchemy import delete, inspect, select, text

from app.config import settings
from app.db import Session, init_db
from app.models import Job, Problem, SearchRecord
from app.services.search import SearchService


def rebuild_search():
    init_db()
    with Session.begin() as session:
        if session.scalar(select(Job).where(Job.status.in_(["pending", "running"]))):
            raise RuntimeError("Дождитесь завершения активной переиндексации")
        dimensions = settings.embedding_dimensions
        columns = inspect(session.connection()).get_columns("search_records")
        embedding_type = next(column["type"] for column in columns if column["name"] == "embedding")
        session.execute(delete(SearchRecord))
        session.execute(text("DROP INDEX IF EXISTS ix_search_embedding"))
        if embedding_type.dim != dimensions:
            session.execute(text(f"ALTER TABLE search_records ALTER COLUMN embedding TYPE vector({dimensions})"))
        problems = list(session.scalars(select(Problem).order_by(Problem.id)))
        for problem in problems:
            SearchService.refresh_search(session, problem)
        session.execute(text("CREATE INDEX ix_search_embedding ON search_records USING hnsw (embedding vector_cosine_ops)"))
    print(f"Перестроен поиск для {len(problems)} задач. Размерность: {dimensions}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Обслуживание LKL")
    parser.add_argument("command", choices=["rebuild-search"])
    parser.parse_args()
    rebuild_search()
