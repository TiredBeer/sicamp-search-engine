from fastapi import APIRouter, Header, Response

from schemas import InternalProblemInput, ManualSolution, ProblemEdit, ProblemInput, TagInput
from ..services.problems import ProblemsService


router = APIRouter()


@router.post("/api/problems", status_code=201)
def create_problem(payload: ProblemInput):
    return ProblemsService.create_problem(payload)



@router.post("/api/internal/problems", status_code=201,
          responses={200: {"description": "Этот импорт уже выполнен"},
                     409: {"description": "Исходные данные ранее импортированной задачи изменились"}})
def internal_create_problem(payload: InternalProblemInput, response: Response,
                            import_key: str | None = Header(default=None, min_length=1, max_length=200)):
    return ProblemsService.internal_create_problem(payload, response, import_key)



@router.get("/api/problems/{problem_id}")
def read_problem(problem_id: int):
    return ProblemsService.read_problem(problem_id)



@router.put("/api/problems/{problem_id}")
def edit_problem(problem_id: int, payload: ProblemEdit):
    return ProblemsService.edit_problem(problem_id, payload)



@router.delete("/api/problems/{problem_id}", status_code=204)
def delete_problem(problem_id: int):
    return ProblemsService.delete_problem(problem_id)



@router.post("/api/problems/{problem_id}/solutions", status_code=201)
def create_solution(problem_id: int, payload: ManualSolution):
    return ProblemsService.create_solution(problem_id, payload)



@router.put("/api/problems/{problem_id}/solutions/{solution_id}")
def edit_solution(problem_id: int, solution_id: int, payload: ManualSolution):
    return ProblemsService.edit_solution(problem_id, solution_id, payload)



@router.delete("/api/problems/{problem_id}/solutions/{solution_id}", status_code=204)
def delete_solution(problem_id: int, solution_id: int):
    return ProblemsService.delete_solution(problem_id, solution_id)



@router.post("/api/problems/{problem_id}/solutions/{solution_id}/tags")
def add_solution_tag(problem_id: int, solution_id: int, payload: TagInput):
    return ProblemsService.add_solution_tag(problem_id, solution_id, payload)
