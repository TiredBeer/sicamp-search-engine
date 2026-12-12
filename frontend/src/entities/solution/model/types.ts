export interface Solution {
  id?: number;
  source: "code" | "llm";
  trusted: boolean;
  key_idea: string;
  sketch: string;
  facts: { name: string | null; statement: string }[];
  reduction: string[];
  tags: string[];
  difficulty: number | null;
  difficulty_reason: string;
  complexity: { time: string; memory: string };
  prerequisite: string[];
  code: string | null;
  origin: string;
}
