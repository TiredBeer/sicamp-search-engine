import { X } from "lucide-react";
import type { Solution } from "../../../entities/solution";
import { TagSelector, type Tag } from "../../../entities/tag";
import { cx } from "../../../shared/lib";
import styles from "./Editor.module.css";
import { NewSolutionTag } from "./NewSolutionTag";
export function SolutionFields({
  value,
  change,
  tags,
}: {
  value: Solution;
  change: (v: Solution) => void;
  tags: Tag[];
}) {
  return (
    <div className={cx(styles, "form-fields")}>
      <label>
        Название или ключевая идея
        <input
          value={value.key_idea}
          onChange={(e) => change({ ...value, key_idea: e.target.value })}
          placeholder="Введите название или ключевую идею"
          maxLength={2000}
        />
      </label>
      <div className={cx(styles, "form-row")}>
        <label>
          <span>
            Время<b>*</b>
          </span>
          <input
            required
            value={value.complexity.time}
            onChange={(e) =>
              change({
                ...value,
                complexity: { ...value.complexity, time: e.target.value },
              })
            }
            placeholder="O(n log n)"
            maxLength={200}
          />
        </label>
        <label>
          <span>
            Память<b>*</b>
          </span>
          <input
            required
            value={value.complexity.memory}
            onChange={(e) =>
              change({
                ...value,
                complexity: { ...value.complexity, memory: e.target.value },
              })
            }
            placeholder="O(n)"
            maxLength={200}
          />
        </label>
        <label>
          <span>
            Сложность<b>*</b>
          </span>
          <select
            required
            value={value.difficulty ?? ""}
            onChange={(e) =>
              change({
                ...value,
                difficulty:
                  e.target.value === "" ? null : Number(e.target.value),
              })
            }
          >
            <option value="">Выберите сложность (1–10)</option>
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} из 10
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Описание алгоритма
        <textarea
          rows={3}
          value={value.sketch}
          onChange={(e) => change({ ...value, sketch: e.target.value })}
        />
      </label>
      <div>
        <span className={cx(styles, "field-label")}>Теги решения</span>
        <div className={cx(styles, "selected-tags")}>
          {value.tags.map((name) => (
            <button
              key={name}
              type="button"
              className={cx(styles, "tag")}
              aria-label={`Убрать тег ${name}`}
              onClick={() =>
                change({
                  ...value,
                  tags: value.tags.filter((tag) => tag !== name),
                })
              }
            >
              {name}
              <X size={12} />
            </button>
          ))}
        </div>
        <TagSelector
          tags={tags}
          selected={value.tags}
          onChange={(t) => change({ ...value, tags: t })}
        />
      </div>
      <NewSolutionTag value={value} change={change} tags={tags} />
      <label>
        Исходный код
        <textarea
          className={cx(styles, "code-input")}
          rows={5}
          value={value.code ?? ""}
          onChange={(e) => change({ ...value, code: e.target.value })}
          placeholder="// Код необязателен"
          maxLength={500000}
        />
      </label>
      <label>
        Источник
        <input
          value={value.origin}
          onChange={(e) => change({ ...value, origin: e.target.value })}
          placeholder="Ссылка или название"
          maxLength={1000}
        />
      </label>
      <label className={cx(styles, "checkbox-row")}>
        <input
          type="checkbox"
          checked={value.source === "llm"}
          onChange={(e) =>
            change({
              ...value,
              source: e.target.checked ? "llm" : "code",
              trusted: false,
            })
          }
        />
        Сгенерировано LLM
      </label>
      <label className={cx(styles, "checkbox-row")}>
        <input
          type="checkbox"
          checked={value.trusted}
          onChange={(e) => change({ ...value, trusted: e.target.checked })}
        />
        Решение проверено
      </label>
    </div>
  );
}
