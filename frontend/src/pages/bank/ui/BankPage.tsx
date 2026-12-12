import { Check, LoaderCircle, Plus, RefreshCw, X } from "lucide-react";
import { type Job, jobNames, statusNames } from "../../../entities/job";
import type { Health, Stats } from "../../../entities/system";
import { cx, formatDate as date } from "../../../shared/lib";
import styles from "./BankPage.module.css";

export function BankPage({
  stats,
  health,
  jobs,
  activeJob,
  onNewProblem,
  onReindex,
  onRefresh,
}: {
  stats: Stats;
  health?: Health;
  jobs: Job[];
  activeJob: boolean;
  onNewProblem: () => void;
  onReindex: (kind: string) => void;
  onRefresh: () => void;
}) {
  return (
    <>
      <div className={cx(styles, "page-heading")}>
        <h1>Банк задач</h1>
        <button
          className={cx(styles, "btn primary")}
          onClick={() => {
            onNewProblem();
          }}
        >
          <Plus size={17} />
          Добавить задачу
        </button>
      </div>
      <div className={cx(styles, "bank-summary")}>
        <span>{stats.problems} задач</span>
        <span>{stats.solutions} решений</span>
        <span>{stats.tags} тегов</span>
      </div>
      <div className={cx(styles, "notice mode-notice")}>
        {health?.llm_provider === "demo"
          ? "Деморежим: автоматический анализ LLM отключён."
          : "Анализ задач выполняется через LLM Gateway."}{" "}
        {health?.embedding_provider === "hash"
          ? "Поиск использует локальное текстовое ранжирование."
          : "Поиск использует семантическую модель эмбеддингов."}
      </div>
      <div className={cx(styles, "management-grid")}>
        {[
          {
            kind: "bank",
            title: "Переиндексировать банк задач",
            text: "Повторно проанализировать все задачи. Сохранить существующие решения и добавить новые.",
          },
          {
            kind: "tags",
            title: "Обновить теги",
            text: "Проверить новые теги и применить их к подходящим задачам и решениям.",
          },
          {
            kind: "embeddings",
            title: "Обновить поисковый индекс",
            text: "Пересчитать эмбеддинги текущей моделью, без повторного анализа условий.",
          },
        ].map((item) => (
          <article className={cx(styles, "white-panel")} key={item.kind}>
            <RefreshCw size={22} />
            <h2>{item.title}</h2>
            <p>{item.text}</p>
            <button
              className={cx(styles, "btn secondary")}
              disabled={!!activeJob}
              onClick={() => onReindex(item.kind)}
            >
              {item.kind === "tags" ? "Обновить теги" : "Запустить"}
            </button>
          </article>
        ))}
      </div>
      <div className={cx(styles, "section-heading")}>
        <h2>История заданий</h2>
        <button className={cx(styles, "text-button")} onClick={onRefresh}>
          <RefreshCw size={14} />
          Обновить
        </button>
      </div>
      <div className={cx(styles, "white-panel jobs-panel")}>
        {jobs.length ? (
          jobs.map((j) => (
            <div className={cx(styles, "job-row")} key={j.id}>
              <span className={cx(styles, `job-status ${j.status}`)}>
                {j.status === "running" ? (
                  <LoaderCircle className={cx(styles, "spin")} size={18} />
                ) : j.status === "succeeded" ? (
                  <Check size={18} />
                ) : j.status === "failed" ? (
                  <X size={18} />
                ) : (
                  <RefreshCw size={17} />
                )}
              </span>
              <div>
                <h3>{jobNames[j.kind]}</h3>
                <p>
                  {j.error ||
                    `${j.completed} из ${j.total} задач · ${date(j.created_at)}`}
                </p>
                {j.result.solutions_added !== undefined && (
                  <span>
                    Новых решений: {j.result.solutions_added} · Новых тегов:{" "}
                    {j.result.promoted_tags?.length ?? 0}
                  </span>
                )}
              </div>
              <span>{statusNames[j.status]}</span>
            </div>
          ))
        ) : (
          <div className={cx(styles, "empty compact")}>
            <p>Переиндексаций пока не было</p>
          </div>
        )}
      </div>
    </>
  );
}
