import { afterEach, describe, expect, it, vi } from "vitest";
import type { Solution } from "../../solution/@x/problem";
import type { ProblemDetail } from "../model/types";
import { addSolutionTag, problemApi } from "./request";

afterEach(() => vi.unstubAllGlobals());

function mockResponse(body: unknown) {
  const fetch = vi
    .fn()
    .mockImplementation(
      async () => new Response(JSON.stringify(body), { status: 200 }),
    );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("problem transport", () => {
  it("shows one deduplicated tag list and removes backend tag categories, including analysis", async () => {
    const dto = { tags: ["DP"], free_tags: ["dp", "New technique"] };
    mockResponse({ solutions: [dto], analysis: { solutions: [dto] } });
    const problem = await problemApi<ProblemDetail>("/problems/1");
    expect(problem.solutions[0].tags.map((tag) => tag.toLowerCase())).toEqual([
      "dp",
      "new technique",
    ]);
    expect(problem.solutions[0]).not.toHaveProperty("free_tags");
    expect((problem.analysis.solutions as Solution[])[0]).not.toHaveProperty(
      "free_tags",
    );
  });

  it("resolves an existing tag synonym before adding it", async () => {
    const fetch = mockResponse({ solutions: [], analysis: {} });
    await addSolutionTag(1, 2, "  dp  ", [
      { id: 1, name: "Dynamic programming", synonyms: ["DP"] },
    ]);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      kind: "closed",
      name: "Dynamic programming",
    });
  });

  it("adds a new tag through the backend queue without changing the displayed tag model", async () => {
    const fetch = mockResponse({
      solutions: [{ tags: [], free_tags: ["New technique"] }],
      analysis: {},
    });
    const result = await addSolutionTag(1, 2, "  New technique  ", []);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      kind: "free",
      name: "New technique",
    });
    expect(result.solutions[0].tags).toEqual(["New technique"]);
    expect(result.solutions[0]).not.toHaveProperty("free_tags");
  });

  it("preserves all displayed tags when saving an edited solution", async () => {
    const fetch = mockResponse({
      solutions: [{ tags: ["Existing"], free_tags: ["New"] }],
      analysis: {},
    });
    const result = await problemApi<ProblemDetail>("/problems/1");
    await problemApi("/problems/1/solutions/2", "PUT", result.solutions[0]);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
      tags: ["Existing", "New"],
    });
  });
});
