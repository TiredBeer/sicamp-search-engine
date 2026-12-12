import { useEffect, useRef, useState } from "react";
import { type Job, jobNames } from "../../entities/job";
import { problemApi as api, type ProblemDetail } from "../../entities/problem";
import type { Solution } from "../../entities/solution";
import type { Health, Stats } from "../../entities/system";
import type { Tag } from "../../entities/tag";
import { message } from "../../shared/lib";

export function useWorkspace() {
  const [error, setError] = useState("");
  const [page, setPage] = useState<"bank" | "manage">("bank");
  const [tags, setTags] = useState<Tag[]>([]),
    [health, setHealth] = useState<Health>(),
    [stats, setStats] = useState<Stats>({
      problems: 0,
      solutions: 0,
      tags: 0,
    });
  const [selectedId, setSelectedId] = useState<number | null>(() => {
      const id = new URLSearchParams(location.search).get("problem");
      return id && /^\d+$/.test(id) ? Number(id) : null;
    }),
    [detail, setDetail] = useState<ProblemDetail>(),
    [detailLoading, setDetailLoading] = useState(false);
  const [problemForm, setProblemForm] = useState<"new" | "edit" | null>(null),
    [solutionForm, setSolutionForm] = useState<Solution | "new" | null>(null),
    [tagSolution, setTagSolution] = useState<Solution | null>(null),
    [viewSolution, setViewSolution] = useState<Solution | null>(null);
  const [confirm, setConfirm] = useState<{
      title: string;
      text: string;
      action: () => Promise<void>;
      label: string;
      destructive?: boolean;
    } | null>(null),
    [confirmBusy, setConfirmBusy] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]),
    [revision, setRevision] = useState(0),
    [toast, setToast] = useState("");
  const previousJobs = useRef<Record<string, string>>({}),
    activeJob = jobs.find((j) => ["pending", "running"].includes(j.status));
  const refresh = () => setRevision((x) => x + 1);
  const selectProblem = (id: number | null) => {
    setError("");
    setSelectedId(id);
    const u = new URL(location.href);
    id
      ? u.searchParams.set("problem", String(id))
      : u.searchParams.delete("problem");
    history.replaceState(null, "", u);
    window.scrollTo({ top: 0 });
  };
  const navigate = (next: typeof page) => {
    setPage(next);
    selectProblem(null);
    setProblemForm(null);
    setSolutionForm(null);
  };
  useEffect(() => {
    const c = new AbortController();
    Promise.all([
      api<Tag[]>("/tags", "GET", undefined, c.signal),
      api<Stats>("/stats", "GET", undefined, c.signal),
      api<Health>("/health", "GET", undefined, c.signal),
    ])
      .then(([t, s, h]) => {
        setTags(t);
        setStats(s);
        setHealth(h);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(message(e));
      });
    return () => c.abort();
  }, [revision]);
  useEffect(() => {
    if (selectedId === null) {
      setDetail(undefined);
      return;
    }
    const c = new AbortController();
    setDetail(undefined);
    setDetailLoading(true);
    api<ProblemDetail>(`/problems/${selectedId}`, "GET", undefined, c.signal)
      .then(setDetail)
      .catch((e) => {
        if (e.name !== "AbortError") setError(message(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setDetailLoading(false);
      });
    return () => c.abort();
  }, [selectedId, revision]);
  useEffect(() => {
    let live = true;
    const poll = async () => {
      try {
        const next = await api<Job[]>("/jobs");
        if (!live) return;
        for (const j of next) {
          const prev = previousJobs.current[j.id];
          if (
            prev &&
            prev !== j.status &&
            ["succeeded", "failed"].includes(j.status)
          ) {
            refresh();
            setToast(
              j.status === "succeeded"
                ? `${jobNames[j.kind]}: завершено`
                : j.error || "Ошибка переиндексации",
            );
          }
        }
        previousJobs.current = Object.fromEntries(
          next.map((j) => [j.id, j.status]),
        );
        setJobs(next);
      } catch {}
    };
    void poll();
    const timer = setInterval(poll, 2500);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(timer);
  }, [toast]);
  const saved = (p: ProblemDetail) => {
    setProblemForm(null);
    setSolutionForm(null);
    setTagSolution(null);
    setDetail(p);
    selectProblem(p.id);
    setPage("bank");
    refresh();
    setToast("Изменения сохранены");
  };
  const schedule = async (kind: string) => {
    const job = await api<Job>(
      kind === "problem"
        ? `/problems/${selectedId}/reindex`
        : `/reindex/${kind}`,
      "POST",
    );
    previousJobs.current[job.id] = job.status;
    setJobs((prev) => [job, ...prev]);
    setToast("Переиндексация запущена");
  };
  const reindex = (kind: string) =>
    setConfirm({
      title: jobNames[kind],
      text:
        kind === "problem"
          ? "Все решения заменятся результатами нового анализа. Исходный код сохранится по порядку решений."
          : kind === "bank"
            ? "Все задачи будут проанализированы повторно. Существующие решения сохранятся; добавятся только новые."
            : kind === "tags"
              ? "Система проверит новые теги и добавит применимые теги к другим задачам и решениям. Обновление выполняется через LLM лагеря."
              : "Эмбеддинги всех задач будут пересчитаны текущей моделью. Вызовы внешней модели могут расходовать квоту.",
      label: "Запустить",
      action: () => schedule(kind),
    });
  const removeSolution = (s: Solution) =>
    setConfirm({
      title: "Удалить решение?",
      text: "Задача и другие её решения сохранятся.",
      label: "Удалить",
      destructive: true,
      action: async () => {
        await api(`/problems/${selectedId}/solutions/${s.id}`, "DELETE");
        refresh();
        setToast("Решение удалено");
      },
    });

  const refreshJobs = async () => {
    try {
      setJobs(await api("/jobs"));
      refresh();
    } catch (error) {
      setError(message(error));
    }
  };
  const removeProblem = () => {
    if (!detail) return;
    setConfirm({
      title: "Удалить задачу?",
      text: "Условие, решения, исходный код и поисковые данные будут удалены.",
      label: "Удалить",
      destructive: true,
      action: async () => {
        await api(`/problems/${detail.id}`, "DELETE");
        selectProblem(null);
        refresh();
        setToast("Задача удалена");
      },
    });
  };
  const editorOpen = Boolean(problemForm || solutionForm);

  return {
    page,
    tags,
    health,
    stats,
    selectedId,
    detail,
    detailLoading,
    problemForm,
    setProblemForm,
    solutionForm,
    setSolutionForm,
    tagSolution,
    setTagSolution,
    viewSolution,
    setViewSolution,
    confirm,
    setConfirm,
    confirmBusy,
    setConfirmBusy,
    jobs,
    revision,
    toast,
    setToast,
    activeJob,
    error,
    navigate,
    selectProblem,
    saved,
    reindex,
    removeSolution,
    refreshJobs,
    removeProblem,
    editorOpen,
    setPage,
  };
}
