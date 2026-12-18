// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { problemApi } from "../../../entities/problem";
import { SearchPage } from "./SearchPage";

vi.mock("../../../entities/problem", () => ({ problemApi: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("retries the same search after a server error and replaces stale results", async () => {
  const response = (title: string) => ({
    items: [
      {
        id: 1,
        title,
        difficulty: 1,
        abstract: "Описание",
        tags: [],
        solution_count: 1,
        origin: "",
      },
    ],
    total: 1,
    query: "",
  });
  const request = vi.mocked(problemApi);
  request
    .mockResolvedValueOnce(response("Старый результат"))
    .mockRejectedValueOnce(new Error("Сервер вернул ошибку 504"))
    .mockResolvedValueOnce(response("Соединение восстановлено"));
  render(
    <SearchPage
      tags={[]}
      revision={0}
      activeJob={false}
      onNewProblem={vi.fn()}
      onSelectProblem={vi.fn()}
      onReindex={vi.fn()}
    />,
  );
  await screen.findByRole("heading", { name: "Старый результат" });
  const input = screen.getByRole("textbox", { name: "Поисковый запрос" });
  fireEvent.change(input, { target: { value: "тот же запрос" } });
  fireEvent.submit(input.closest("form")!);
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("heading", { name: "Старый результат" }),
  ).toBeNull();
  expect(screen.getByRole("button", { name: "Повторить поиск" })).toBeDefined();
  fireEvent.submit(input.closest("form")!);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  await screen.findByRole("heading", { name: "Соединение восстановлено" });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(
    screen.queryByRole("heading", { name: "Старый результат" }),
  ).toBeNull();
});

it("marks detected tags, moves active filters first and allows overriding detection", async () => {
  const request = vi.mocked(problemApi);
  request.mockImplementation(async (path) => {
    const params = new URLSearchParams(path.split("?")[1]);
    const matched =
      params.get("q") === "задача на бфс" &&
      params.get("detect_tags") === "true" &&
      !params.getAll("excluded_tags").includes("BFS") &&
      !params.getAll("ignored_tags").includes("BFS");
    return {
      items: [
        {
          id: 1,
          title: "Задача",
          score: 0.875,
          tags: [],
          difficulty: 4,
          solution_count: 1,
        },
      ],
      total: 1,
      query: params.get("q"),
      matched_tags: matched ? ["BFS"] : [],
    };
  });
  render(
    <SearchPage
      tags={[
        { id: 1, name: "DFS", synonyms: ["дфс"] },
        { id: 2, name: "BFS", synonyms: ["бфс"] },
      ]}
      revision={0}
      activeJob={false}
      onNewProblem={vi.fn()}
      onSelectProblem={vi.fn()}
      onReindex={vi.fn()}
    />,
  );
  await screen.findByText("Схожесть: 87.5%");
  const input = screen.getByRole("textbox", { name: "Поисковый запрос" });
  fireEvent.change(input, { target: { value: "задача на бфс" } });
  fireEvent.submit(input.closest("form")!);

  const required = await screen.findByRole("checkbox", {
    name: "BFS: Обязательно",
  });
  expect(screen.getAllByRole("checkbox")[0]).toBe(required);
  expect(
    screen.getByText(/Найденные в запросе теги отмечены в фильтрах/),
  ).toBeDefined();
  expect(request).toHaveBeenCalledTimes(2);

  fireEvent.click(required);
  const excluded = screen.getByRole("checkbox", { name: "BFS: Исключить" });
  expect(excluded.getAttribute("aria-checked")).toBe("mixed");
  expect(screen.getAllByRole("checkbox")[0]).toBe(excluded);
  await waitFor(() =>
    expect(request.mock.lastCall?.[0]).toContain("excluded_tags=BFS"),
  );

  fireEvent.click(excluded);
  await waitFor(() =>
    expect(request.mock.lastCall?.[0]).toContain("ignored_tags=BFS"),
  );
  expect(
    screen
      .getByRole("checkbox", { name: "BFS: Безразлично" })
      .getAttribute("aria-checked"),
  ).toBe("false");

  fireEvent.click(screen.getByRole("checkbox", { name: "DFS: Безразлично" }));
  await waitFor(() => expect(request.mock.lastCall?.[0]).toContain("tags=DFS"));

  fireEvent.click(screen.getByRole("button", { name: "Сбросить" }));
  await waitFor(() =>
    expect(request.mock.lastCall?.[0]).toContain("detect_tags=false"),
  );
  expect(
    screen.queryByText(/Найденные в запросе теги отмечены в фильтрах/),
  ).toBeNull();
});
