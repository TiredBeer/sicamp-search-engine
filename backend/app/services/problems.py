from datetime import timezone

from fastapi import HTTPException

from schemas import SolutionData
from ..models import Problem, Solution
from ..providers import normalize
from .tags import TagsService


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
