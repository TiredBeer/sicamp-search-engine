import { Plus } from "lucide-react";
import { useState } from "react";
import type { Solution } from "../../../entities/solution";
import type { Tag } from "../../../entities/tag";
import { cx } from "../../../shared/lib";
import styles from "./Editor.module.css";
export function NewSolutionTag({
  value,
  change,
  tags,
}: {
  value: Solution;
  change: (value: Solution) => void;
  tags: Tag[];
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const add = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const known = tags.find((tag) =>
      [tag.name, ...tag.synonyms].some(
        (alias) => alias.toLocaleLowerCase() === trimmed.toLocaleLowerCase(),
      ),
    );
    const canonical = known?.name ?? trimmed;
    if (
      value.tags.some(
        (tag) => tag.toLocaleLowerCase() === canonical.toLocaleLowerCase(),
      )
    ) {
      setError("Этот тег уже добавлен к решению.");
      return;
    }
    if (value.tags.length >= 100) {
      setError("Можно добавить не более 100 тегов.");
      return;
    }
    change({ ...value, tags: [...value.tags, canonical] });
    setName("");
    setError("");
  };
  return (
    <div className="flex flex-col gap-3">
      <label>
        Добавить тег
        <div className={cx(styles, "flex items-center gap-2")}>
          <input
            value={name}
            maxLength={120}
            placeholder="Название тега"
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
          />
          <button
            type="button"
            className={cx(styles, "btn secondary")}
            disabled={!name.trim()}
            onClick={add}
          >
            <Plus size={16} />
            Добавить
          </button>
        </div>
      </label>
      {error && (
        <p role="alert" className={cx(styles, "error-box")}>
          {error}
        </p>
      )}
      <p className={cx(styles, "notice")}>
        Тег сохранится у этого решения. Чтобы система могла добавить новый тег к
        другим задачам, запустите «Обновить теги» на странице «Банк задач».
      </p>
    </div>
  );
}
