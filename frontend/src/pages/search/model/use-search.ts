import { useEffect, useState } from "react";
import {
  problemApi as api,
  type SearchResults,
} from "../../../entities/problem";
import { message } from "../../../shared/lib";
import type { FilterState } from "../../../shared/ui";

export function useSearch(revision: number) {
  const [requestNumber, setRequestNumber] = useState(0);
  const [query, setQuery] = useState(""),
    [submitted, setSubmitted] = useState(""),
    [tagFilters, setTagFilters] = useState<Record<string, FilterState>>({}),
    [detectedTags, setDetectedTags] = useState<string[]>([]),
    [detectTags, setDetectTags] = useState(true),
    [difficulty, setDifficulty] = useState<Record<number, FilterState>>({}),
    [sort, setSort] = useState("relevance"),
    [offset, setOffset] = useState(0);
  const [results, setResults] = useState<SearchResults>({
      items: [],
      total: 0,
      query: "",
      matched_tags: [],
    }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [mobileFilters, setMobileFilters] = useState(false);
  const selectedTags = [
    ...new Set([
      ...detectedTags.filter(
        (tag) =>
          !Object.hasOwn(tagFilters, tag) || tagFilters[tag] === "required",
      ),
      ...Object.keys(tagFilters).filter(
        (tag) => tagFilters[tag] === "required",
      ),
    ]),
  ];
  const excludedTags = Object.keys(tagFilters).filter(
    (tag) => tagFilters[tag] === "excluded",
  );
  const matchedTags = detectedTags.filter((tag) => selectedTags.includes(tag));

  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    const p = new URLSearchParams({
      q: submitted,
      offset: String(offset),
      limit: "5",
      sort,
      detect_tags: String(detectTags),
    });
    for (const [tag, state] of Object.entries(tagFilters)) {
      const param =
        state === "required"
          ? "tags"
          : state === "excluded"
            ? "excluded_tags"
            : "ignored_tags";
      p.append(param, tag);
    }
    for (const [value, state] of Object.entries(difficulty)) {
      if (state !== "neutral")
        p.append(
          state === "required" ? "difficulty" : "excluded_difficulty",
          value,
        );
    }
    api<SearchResults>("/problems?" + p, "GET", undefined, c.signal)
      .then((data) => {
        if (c.signal.aborted) return;
        setResults(data);
        setDetectedTags(data.matched_tags ?? []);
      })
      .catch((e) => {
        if (!c.signal.aborted && e.name !== "AbortError") setError(message(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [
    submitted,
    tagFilters,
    detectTags,
    difficulty,
    sort,
    offset,
    revision,
    requestNumber,
  ]);

  useEffect(() => {
    if (!loading && offset > 0 && results.total <= offset) setOffset(0);
  }, [loading, offset, results.total]);
  const setTagFilter = (tag: string, state: FilterState) => {
    setTagFilters((filters) => ({ ...filters, [tag]: state }));
    setOffset(0);
  };
  const setDifficultyFilter = (value: number, state: FilterState) => {
    setDifficulty((filters) => ({ ...filters, [value]: state }));
    setOffset(0);
  };
  const reset = () => {
    setTagFilters({});
    setDetectedTags([]);
    setDetectTags(false);
    setDifficulty({});
    setOffset(0);
  };
  const changeSubmitted = (value: string) => {
    if (submitted !== value) {
      setTagFilters((filters) =>
        Object.fromEntries(
          Object.entries(filters).filter(([, state]) => state !== "neutral"),
        ),
      );
      setDetectedTags([]);
      setDetectTags(true);
    }
    setSubmitted(value);
    setOffset(0);
  };
  const clearSearch = () => {
    setQuery("");
    changeSubmitted("");
  };
  const submitSearch = () => {
    changeSubmitted(query);
    setRequestNumber((number) => number + 1);
  };

  return {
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
    totalPages: Math.ceil(results.total / 5),
    currentPage: offset / 5 + 1,
  };
}
