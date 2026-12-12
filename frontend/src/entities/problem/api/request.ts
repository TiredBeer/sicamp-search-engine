import { api } from "../../../shared/api";
import type { Solution } from "../../solution/@x/problem";
import type { Tag } from "../../tag/@x/problem";
import type { ProblemDetail } from "../model/types";

type SolutionDto = Solution & { free_tags?: string[] };
function solutionFromDto({
  free_tags = [],
  ...solution
}: SolutionDto): Solution {
  const names = new Map<string, string>();
  for (const name of [...solution.tags, ...free_tags])
    names.set(name.trim().toLocaleLowerCase(), name);
  return { ...solution, tags: [...names.values()] };
}
function problemFromDto(problem: ProblemDetail): ProblemDetail {
  const solutions = problem.solutions.map(solutionFromDto);
  const analysisSolutions = problem.analysis.solutions;
  return {
    ...problem,
    solutions,
    analysis: {
      ...problem.analysis,
      ...(Array.isArray(analysisSolutions)
        ? { solutions: analysisSolutions.map(solutionFromDto) }
        : {}),
    },
  };
}
export async function problemApi<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const data = await api<T>(path, method, body, signal);
  if (
    data &&
    typeof data === "object" &&
    "solutions" in data &&
    "analysis" in data
  ) {
    return problemFromDto(data as unknown as ProblemDetail) as T;
  }
  return data;
}
export async function addSolutionTag(
  problemId: number,
  solutionId: number,
  name: string,
  tags: Tag[],
) {
  const normalized = name.trim().toLocaleLowerCase();
  const existing = tags.find((tag) =>
    [tag.name, ...tag.synonyms].some(
      (value) => value.toLocaleLowerCase() === normalized,
    ),
  );
  return problemApi<ProblemDetail>(
    `/problems/${problemId}/solutions/${solutionId}/tags`,
    "POST",
    {
      kind: existing ? "closed" : "free",
      name: existing?.name ?? name.trim(),
    },
  );
}
