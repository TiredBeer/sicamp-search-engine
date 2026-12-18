import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Filter,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import React from "react";
import type { Health } from "../../../entities/system";
import { Chips, TagSelector, type Tag } from "../../../entities/tag";
import { solutionCount as count, cx } from "../../../shared/lib";
import {
  Badge,
  ErrorBox,
  FilterCheckbox,
  FilterCheckboxIcon,
  Preloader,
} from "../../../shared/ui";
import { useSearch } from "../model/use-search";
import styles from "./SearchPage.module.css";

export function SearchPage({
  tags,
  health,
  revision,
  onNewProblem,
  onSelectProblem,
  onReindex,
  activeJob,
}: {
  tags: Tag[];
  health?: Health;
  revision: number;
  onNewProblem: () => void;
  onSelectProblem: (id: number) => void;
  onReindex: (kind: string) => void;
  activeJob: boolean;
}) {
  const {
    query,
    setQuery,
    selectedTags,
    excludedTags,
    matchedTags,
    setTagFilter,
    difficulty,
    setDifficultyFilter,
    sort,
    setSort,
    offset,
    setOffset,
    results,
    loading,
    error,
    clearSearch,
    submitSearch,
    mobileFilters,
    setMobileFilters,
    reset,
    totalPages,
    currentPage,
  } = useSearch(revision);
  return (
    <div>
      <ErrorBox error={error} />
      <>
        <div className={cx(styles, "page-heading")}>
          <h1>Поиск задач</h1>
          <button
            className={cx(styles, "btn primary")}
            onClick={() => onNewProblem()}
          >
            <Plus size={17} />
            Добавить задачу
          </button>
        </div>
        <section className={cx(styles, "search-area")}>
          <form
            className={cx(styles, "search-form")}
            onSubmit={(e) => {
              e.preventDefault();
              submitSearch();
            }}
          >
            <Search size={21} />
            <input
              aria-label="Поисковый запрос"
              placeholder="Опишите задачу, алгоритм или идею"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className={cx(styles, "icon-btn")}
                aria-label="Очистить запрос"
                onClick={clearSearch}
              >
                <X size={17} />
              </button>
            )}
            <button type="submit" className={cx(styles, "btn primary")}>
              Найти
            </button>
          </form>
          {matchedTags.length > 0 && (
            <p className={cx(styles, "detected-tags")} role="status">
              <AlertCircle size={16} />
              Найденные в запросе теги отмечены в фильтрах:{" "}
              {matchedTags.join(", ")}.
            </p>
          )}
          {(selectedTags.length > 0 || excludedTags.length > 0) && (
            <div className={cx(styles, "active-filters")}>
              {selectedTags.map((t) => (
                <button
                  key={t}
                  aria-label={`Снять обязательный тег ${t}`}
                  onClick={() => setTagFilter(t, "neutral")}
                >
                  {t}
                  <X size={12} />
                </button>
              ))}
              {excludedTags.map((t) => (
                <button
                  key={t}
                  className={cx(styles, "excluded-tag")}
                  aria-label={`Снять исключение тега ${t}`}
                  onClick={() => setTagFilter(t, "neutral")}
                >
                  Без {t}
                  <X size={12} />
                </button>
              ))}
            </div>
          )}
          {health?.embedding_provider === "hash" && (
            <p className={cx(styles, "mode-caption")}>
              Деморежим: локальное текстовое ранжирование. Семантический поиск
              доступен после подключения модели эмбеддингов.
            </p>
          )}
        </section>
        <div className={cx(styles, "search-layout")}>
          <aside
            className={cx(
              styles,
              `filters ${mobileFilters ? "mobile-open" : ""}`,
            )}
          >
            <h2>
              <Filter size={17} />
              Фильтры
            </h2>
            <h3>Теги</h3>
            <TagSelector
              tags={tags}
              selected={selectedTags}
              excluded={excludedTags}
              onFilterChange={setTagFilter}
            />
            <p className={cx(styles, "filter-note")}>
              Нажимайте на клетку для смены состояния.
              <span className={styles["filter-legend"]}>
                <span>
                  <FilterCheckboxIcon state="neutral" /> Безразлично
                </span>
                <span>
                  <FilterCheckboxIcon state="required" /> Обязательно
                </span>
                <span>
                  <FilterCheckboxIcon state="excluded" /> Исключить
                </span>
              </span>
              Задача должна содержать все обязательные теги.
            </p>
            <div className={cx(styles, "filter-divider")} />
            <fieldset className={cx(styles, "difficulty-filter")}>
              <legend>Сложность</legend>
              <div className={cx(styles, "difficulty-options")}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((value) => (
                  <FilterCheckbox
                    key={value}
                    label={String(value)}
                    state={difficulty[value] ?? "neutral"}
                    onChange={(state) => setDifficultyFilter(value, state)}
                  />
                ))}
              </div>
            </fieldset>
            <p className={cx(styles, "filter-note")}>
              Любая из обязательных сложностей, кроме исключенных.
            </p>
            <button className={cx(styles, "reset-filters")} onClick={reset}>
              Сбросить
            </button>
          </aside>
          <section className={cx(styles, "results")}>
            <div className={cx(styles, "results-heading")}>
              <h2>
                {error
                  ? "Поиск недоступен"
                  : loading
                    ? "Ищем задачи…"
                    : `Найдено ${results.total} задач`}
              </h2>
              <div className={cx(styles, "actions")}>
                <button
                  className={cx(styles, "btn secondary mobile-filter")}
                  onClick={() => setMobileFilters((v) => !v)}
                >
                  <Filter size={15} />
                  Фильтры
                </button>
                <select
                  aria-label="Порядок результатов"
                  className={cx(styles, "sort-select")}
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value);
                    setOffset(0);
                  }}
                >
                  <option value="relevance">По релевантности</option>
                  <option value="newest">Сначала новые</option>
                  <option value="oldest">Сначала старые</option>
                </select>
              </div>
            </div>
            {error ? (
              <div className={cx(styles, "empty")}>
                <Search size={29} />
                <h3>Не удалось загрузить задачи</h3>
                <p>Проверьте соединение и повторите запрос.</p>
                <button
                  className={cx(styles, "btn secondary")}
                  onClick={submitSearch}
                >
                  Повторить поиск
                </button>
              </div>
            ) : loading ? (
              <Preloader label="Ищем задачи…" />
            ) : results.items.length ? (
              <div className={cx(styles, "result-list")}>
                {results.items.map((p) => (
                  <article className={cx(styles, "result-card")} key={p.id}>
                    <div className={cx(styles, "result-title")}>
                      <button onClick={() => onSelectProblem(p.id)}>
                        <h3>{p.title}</h3>
                      </button>
                      <div className={cx(styles, "result-metrics")}>
                        {p.score != null && (
                          <span title="Косинусная схожесть. Чем больше процент, тем ближе задача к запросу">
                            Схожесть: {(p.score * 100).toFixed(1)}%
                          </span>
                        )}
                        <span>
                          Сложность: <Badge value={p.difficulty} />
                        </span>
                      </div>
                    </div>
                    <p className={cx(styles, "result-abstract")}>
                      {p.abstract ||
                        "Математическая постановка пока не добавлена."}
                    </p>
                    <div className={cx(styles, "tag-line")}>
                      <Chips names={p.tags} />
                    </div>
                    <div className={cx(styles, "result-footer")}>
                      <span>
                        {count(p.solution_count)}
                        {p.origin && ` · ${p.origin}`}
                      </span>
                      <button
                        className={cx(styles, "open-link")}
                        onClick={() => onSelectProblem(p.id)}
                      >
                        Открыть
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className={cx(styles, "empty")}>
                <Search size={29} />
                <h3>Задач не найдено</h3>
                <p>Измените запрос или сбросьте фильтры.</p>
                <button
                  className={cx(styles, "btn secondary")}
                  onClick={() => {
                    reset();
                    clearSearch();
                  }}
                >
                  Сбросить поиск
                </button>
              </div>
            )}
            {!loading && !error && results.total > 0 && (
              <div className={cx(styles, "pagination")}>
                <span>
                  {offset + 1}–{Math.min(offset + 5, results.total)} из{" "}
                  {results.total}
                </span>
                <div>
                  <button
                    className={cx(styles, "page-arrow")}
                    aria-label="Предыдущая страница"
                    disabled={offset === 0}
                    onClick={() => setOffset(offset - 5)}
                  >
                    <ArrowLeft size={16} />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(
                      (n) =>
                        n === 1 ||
                        n === totalPages ||
                        Math.abs(n - currentPage) <= 1,
                    )
                    .map((n, i, arr) => (
                      <React.Fragment key={n}>
                        {i > 0 && n - arr[i - 1] > 1 && (
                          <span className={cx(styles, "ellipsis")}>…</span>
                        )}
                        <button
                          className={cx(
                            styles,
                            n === currentPage
                              ? "page-number active"
                              : "page-number",
                          )}
                          aria-label={`Страница ${n}`}
                          aria-current={n === currentPage ? "page" : undefined}
                          onClick={() => setOffset((n - 1) * 5)}
                        >
                          {n}
                        </button>
                      </React.Fragment>
                    ))}
                  <button
                    className={cx(styles, "page-arrow")}
                    aria-label="Следующая страница"
                    disabled={offset + 5 >= results.total}
                    onClick={() => setOffset(offset + 5)}
                  >
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}
            <button
              className={cx(styles, "bank-reindex text-button")}
              disabled={!!activeJob}
              onClick={() => onReindex("bank")}
            >
              <RefreshCw size={15} />
              Переиндексировать банк задач
            </button>
          </section>
        </div>
      </>
    </div>
  );
}
