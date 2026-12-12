import { Check, LoaderCircle, Plus, X } from "lucide-react";
import React, { useState } from "react";
import {
  problemApi as api,
  type ProblemDetail,
} from "../../../entities/problem";
import { emptySolution, type Solution } from "../../../entities/solution";
import type { Health } from "../../../entities/system";
import type { Tag } from "../../../entities/tag";
import { cx, message } from "../../../shared/lib";
import { ErrorBox } from "../../../shared/ui";
import styles from "./Editor.module.css";
import { EditorLayout } from "./EditorLayout";
import { SolutionFields } from "./SolutionFields";
export function ProblemForm({
  problem,
  tags,
  health,
  close,
  saved,
}: {
  problem?: ProblemDetail;
  tags: Tag[];
  health?: Health;
  close: () => void;
  saved: (p: ProblemDetail) => void;
}) {
  const [value, setValue] = useState({
    title: problem?.title ?? "",
    statement: problem?.statement ?? "",
    abstract: problem?.abstract ?? "",
    origin: problem?.origin ?? "",
  });
  const [solutions, setSolutions] = useState<Solution[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const payload = problem
        ? value
        : {
            ...value,
            abstract: value.abstract || null,
            solutions,
          };
      saved(
        await api<ProblemDetail>(
          problem ? `/problems/${problem.id}` : "/problems",
          problem ? "PUT" : "POST",
          payload,
        ),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <EditorLayout
      title={problem ? "Редактировать задачу" : "Добавить задачу"}
      close={() => !busy && close()}
      busy={busy}
    >
      <form id="problem-editor" onSubmit={submit}>
        <div className={cx(styles, "modal-content form-fields")}>
          <ErrorBox error={error} />
          {!problem && health?.llm_provider === "demo" && (
            <div className={cx(styles, "notice")}>
              Деморежим: условие и ваши решения сохранятся без вызова LLM. Новые
              подходы автоматически не генерируются.
            </div>
          )}
          <label>
            Название <b>*</b>
            <input
              autoFocus
              required
              value={value.title}
              onChange={(e) => setValue({ ...value, title: e.target.value })}
              maxLength={300}
              placeholder="Например, кратчайший путь"
            />
          </label>
          <label>
            Условие задачи <b>*</b>
            <textarea
              required
              rows={8}
              value={value.statement}
              onChange={(e) =>
                setValue({ ...value, statement: e.target.value })
              }
              placeholder="Полный текст с ограничениями, форматом ввода и вывода"
              maxLength={500000}
            />
          </label>
          <label>
            Математическая постановка
            <textarea
              rows={3}
              value={value.abstract}
              onChange={(e) => setValue({ ...value, abstract: e.target.value })}
              placeholder="Условие без легенды — необязательно"
            />
          </label>
          <label>
            Источник
            <input
              value={value.origin}
              onChange={(e) => setValue({ ...value, origin: e.target.value })}
              placeholder="Timus, Codeforces или ссылка"
              maxLength={1000}
            />
          </label>
          {!problem && (
            <div className={cx(styles, "initial-solutions")}>
              <h3>
                Известные решения <span>{solutions.length}</span>
              </h3>
              {solutions.map((s, i) => (
                <details key={i} open>
                  <summary>
                    Решение {i + 1}
                    <button
                      type="button"
                      className={cx(styles, "icon-btn danger")}
                      aria-label={`Убрать решение ${i + 1}`}
                      onClick={(e) => {
                        e.preventDefault();
                        setSolutions(solutions.filter((_, n) => n !== i));
                      }}
                    >
                      <X size={16} />
                    </button>
                  </summary>
                  <SolutionFields
                    value={s}
                    tags={tags}
                    change={(v) =>
                      setSolutions(solutions.map((x, n) => (n === i ? v : x)))
                    }
                  />
                </details>
              ))}
              <button
                type="button"
                className={cx(styles, "btn secondary")}
                onClick={() => setSolutions([...solutions, emptySolution()])}
              >
                <Plus size={16} />
                Добавить решение
              </button>
            </div>
          )}
        </div>
        <div className={cx(styles, "modal-footer")}>
          <button
            type="button"
            className={cx(styles, "btn secondary")}
            onClick={close}
            disabled={busy}
          >
            Отмена
          </button>
          <button className={cx(styles, "btn primary")} disabled={busy}>
            {busy ? (
              <LoaderCircle size={16} className={cx(styles, "spin")} />
            ) : (
              <Check size={16} />
            )}{" "}
            {busy ? "Сохраняем…" : "Сохранить задачу"}
          </button>
        </div>
      </form>
    </EditorLayout>
  );
}
