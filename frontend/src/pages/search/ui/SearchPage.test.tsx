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
