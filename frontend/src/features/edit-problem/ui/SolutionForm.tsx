import { Check, LoaderCircle } from "lucide-react";
import React, { useState } from "react";
import {
  problemApi as api,
  type ProblemDetail,
} from "../../../entities/problem";
import { emptySolution, type Solution } from "../../../entities/solution";
import type { Tag } from "../../../entities/tag";
import { cx, message } from "../../../shared/lib";
import { ErrorBox } from "../../../shared/ui";
import styles from "./Editor.module.css";
import { EditorLayout } from "./EditorLayout";
import { SolutionFields } from "./SolutionFields";
export function SolutionForm({
  problemId,
  solution,
  tags,
  close,
  saved,
}: {
  problemId: number;
  solution?: Solution;
  tags: Tag[];
  close: () => void;
  saved: (p: ProblemDetail) => void;
}) {
  const [value, change] = useState(solution ?? emptySolution()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      saved(
        await api<ProblemDetail>(
          `/problems/${problemId}/solutions${solution ? "/" + solution.id : ""}`,
          solution ? "PUT" : "POST",
          value,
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
      title={solution ? "Редактировать решение" : "Добавить решение"}
      close={() => !busy && close()}
      busy={busy}
    >
      <form id="solution-editor" onSubmit={submit}>
        <div className={cx(styles, "modal-content")}>
          <ErrorBox error={error} />
          <SolutionFields value={value} tags={tags} change={change} />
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
            Сохранить решение
          </button>
        </div>
      </form>
    </EditorLayout>
  );
}
