import type { Solution } from "./types";
export const emptySolution = (): Solution => ({
  source: "code",
  trusted: false,
  key_idea: "",
  sketch: "",
  facts: [],
  reduction: [],
  tags: [],
  difficulty: null,
  difficulty_reason: "",
  complexity: { time: "", memory: "" },
  prerequisite: [],
  code: "",
  origin: "",
});
