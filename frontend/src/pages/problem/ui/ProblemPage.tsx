import {
  ArrowLeft,
  Check,
  Code2,
  FileJson,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ProblemDetail } from "../../../entities/problem";
import type { Solution } from "../../../entities/solution";
import { Chips } from "../../../entities/tag";
import {
  solutionCount as count,
  cx,
  formatDate as date,
} from "../../../shared/lib";
import { Badge, Preloader } from "../../../shared/ui";
import styles from "./ProblemPage.module.css";

export function ProblemPage({
  detail,
  detailLoading,
  activeJob,
  onBack,
  onEditProblem,
  onDeleteProblem,
  onEditSolution,
  onAddTag,
  onViewSolution,
  onRemoveSolution,
  onReindex,
}: {
  detail?: ProblemDetail;
  detailLoading: boolean;
  activeJob: boolean;
  onBack: () => void;
  onEditProblem: () => void;
  onDeleteProblem: () => void;
  onEditSolution: (solution: Solution | "new") => void;
  onAddTag: (solution: Solution) => void;
  onViewSolution: (solution: Solution) => void;
  onRemoveSolution: (solution: Solution) => void;
  onReindex: (kind: string) => void;
}) {
  return (
    <>
      <button className={cx(styles, "back-link")} onClick={() => onBack()}>
        <ArrowLeft size={16} />
        Все задачи
      </button>
      {detailLoading ? (
        <Preloader label="Загружаем задачу…" />
      ) : (
        detail && (
          <>
            <div className={cx(styles, "page-heading detail-heading")}>
              <h1>{detail.title}</h1>
              <div className={cx(styles, "actions")}>
                <button
                  className={cx(styles, "btn secondary")}
                  onClick={() => onEditProblem()}
                >
                  <Pencil size={15} />
                  Редактировать
                </button>
                <button
                  className={cx(styles, "btn danger-secondary")}
                  onClick={onDeleteProblem}
                >
                  <Trash2 size={15} />
                  Удалить
                </button>
              </div>
            </div>
            <div className={cx(styles, "detail-summary")}>
              <div className={cx(styles, "tag-line")}>
                <Chips names={detail.tags} />
              </div>
              <div>
                <Badge value={detail.difficulty} />
                <span>
                  {count(detail.solutions.length)} · Обновлено{" "}
                  {date(detail.updated_at)}
                </span>
              </div>
            </div>
            <div className={cx(styles, "detail-layout")}>
              <div>
                <section className={cx(styles, "white-panel statement-panel")}>
                  <h2>Условие</h2>
                  <p className={cx(styles, "pre-wrap")}>{detail.statement}</p>
                  {detail.abstract && (
                    <>
                      <div className={cx(styles, "section-divider")} />
                      <h2>Математическая постановка</h2>
                      <p className={cx(styles, "pre-wrap")}>
                        {detail.abstract}
                      </p>
                    </>
                  )}
                </section>
                <section className={cx(styles, "solutions-section")}>
                  <div className={cx(styles, "section-heading")}>
                    <h2>Решения · {detail.solutions.length}</h2>
                    <button
                      className={cx(styles, "text-button")}
                      onClick={() => onEditSolution("new")}
                    >
                      <Plus size={16} />
                      Добавить решение
                    </button>
                  </div>
                  {detail.solutions.map((s, i) => (
                    <article className={cx(styles, "solution-card")} key={s.id}>
                      <h3>{s.key_idea || `Решение ${i + 1}`}</h3>
                      <div className={cx(styles, "solution-meta")}>
                        Время {s.complexity.time || "—"} · Память{" "}
                        {s.complexity.memory || "—"}
                        {s.source === "llm" && (
                          <span className={cx(styles, "llm-label")}>
                            <Sparkles size={13} />
                            Сгенерировано LLM
                          </span>
                        )}
                        {s.trusted && (
                          <span className={cx(styles, "trusted")}>
                            <Check size={13} />
                            Проверено
                          </span>
                        )}
                      </div>
                      <div className={cx(styles, "solution-tag-row")}>
                        <span>Теги:</span>
                        <div className={cx(styles, "tag-line")}>
                          <Chips names={s.tags} />
                          <button
                            className={cx(styles, "tag add-tag")}
                            onClick={() => onAddTag(s)}
                          >
                            <Plus size={12} />
                            Добавить тег
                          </button>
                        </div>
                      </div>
                      <div className={cx(styles, "solution-difficulty")}>
                        Сложность: <Badge value={s.difficulty} />
                      </div>
                      <div className={cx(styles, "solution-actions")}>
                        <button onClick={() => onViewSolution(s)}>
                          Посмотреть
                        </button>
                        <button onClick={() => onEditSolution(s)}>
                          Редактировать
                        </button>
                        <button
                          className={cx(styles, "danger")}
                          onClick={() => onRemoveSolution(s)}
                        >
                          Удалить
                        </button>
                      </div>
                    </article>
                  ))}
                  {!detail.solutions.length && (
                    <div className={cx(styles, "empty compact")}>
                      <Code2 size={26} />
                      <h3>Нет решений</h3>
                      <p>
                        Добавьте решение вручную или запустите переиндексацию.
                      </p>
                    </div>
                  )}
                </section>
                <button
                  className={cx(styles, "btn secondary reindex-problem")}
                  disabled={!!activeJob}
                  onClick={() => onReindex("problem")}
                >
                  <RefreshCw size={15} />
                  Переиндексировать задачу
                </button>
                <details className={cx(styles, "analysis-json")}>
                  <summary>
                    <FileJson size={15} />
                    JSON задачи
                  </summary>
                  <pre>{JSON.stringify(detail.analysis, null, 2)}</pre>
                </details>
              </div>
              <aside className={cx(styles, "detail-aside")}>
                <h3>Источник задачи</h3>
                <p>{detail.origin || "Не указан"}</p>
                <div className={cx(styles, "aside-divider")} />
                <h3>О решениях</h3>
                <p>Каждый подход имеет свои теги, сложность и асимптотику.</p>
                <p className={cx(styles, "muted")}>
                  Отметка LLM показывает происхождение решения.
                </p>
              </aside>
            </div>
          </>
        )
      )}
    </>
  );
}
