import type { Solution } from "../../solution/@x/problem";
export interface Problem {
  id: number;
  title: string;
  origin: string;
  abstract: string;
  difficulty: number | null;
  tags: string[];
  solution_count: number;
  llm_solution_count: number;
  created_at: string;
  updated_at: string;
  score?: number | null;
}
export interface ProblemDetail extends Problem {
  statement: string;
  solutions: Solution[];
  analysis: Record<string, unknown>;
}
export interface SearchResults {
  items: Problem[];
  total: number;
  query: string;
  matched_tags: string[];
}
