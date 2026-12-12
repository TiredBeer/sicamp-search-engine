import { LoaderCircle } from "lucide-react";
import { useId, useState } from "react";
import { addSolutionTag, type ProblemDetail } from "../../../entities/problem";
import type { Solution } from "../../../entities/solution";
import type { Tag } from "../../../entities/tag";
import { message } from "../../../shared/lib";
import { ErrorBox, Modal } from "../../../shared/ui";

export function AddTag({
  problemId,
  solution,
  tags,
  close,
  saved,
}: {
  problemId: number;
  solution: Solution;
  tags: Tag[];
  close: () => void;
  saved: (problem: ProblemDetail) => void;
}) {
  const listId = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !name.trim()) return;
    const canonical =
      tags.find((tag) =>
        [tag.name, ...tag.synonyms].some(
          (alias) =>
            alias.toLocaleLowerCase() === name.trim().toLocaleLowerCase(),
        ),
      )?.name ?? name.trim();
    if (
      solution.tags.some(
        (tag) => tag.toLocaleLowerCase() === canonical.toLocaleLowerCase(),
      )
    ) {
      setError("Этот тег уже добавлен к решению.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      saved(await addSolutionTag(problemId, solution.id!, name, tags));
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Добавить тег к решению" close={() => !busy && close()}>
      <form onSubmit={submit}>
        <div className="modal-content form-fields">
          <ErrorBox error={error} />
          <label>
            Название тега
            <input
              autoFocus
              required
              maxLength={120}
              value={name}
              list={listId}
              onChange={(event) => setName(event.target.value)}
              placeholder="Выберите или введите новый тег"
            />
          </label>
          <datalist id={listId}>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.name} />
            ))}
          </datalist>
          <p className="notice">
            Тег добавится к этому решению. Чтобы система могла добавить новый
            тег к другим задачам, запустите «Обновить теги» на странице «Банк
            задач».
          </p>
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="btn secondary"
            disabled={busy}
            onClick={close}
          >
            Отмена
          </button>
          <button className="btn primary" disabled={busy || !name.trim()}>
            {busy && <LoaderCircle size={16} className="spin" />}Добавить тег
          </button>
        </div>
      </form>
    </Modal>
  );
}
