import { useEffect, useState } from "react";
import {
  problemApi as api,
  type SearchResults,
} from "../../../entities/problem";
import { message } from "../../../shared/lib";
export function useSearch(revision: number) {
  const [requestNumber, setRequestNumber] = useState(0);
  const [query, setQuery] = useState(""),
    [submitted, setSubmitted] = useState(""),
    [selectedTags, setSelectedTags] = useState<string[]>([]),
    [difficulty, setDifficulty] = useState<number[]>([]),
    [sort, setSort] = useState("relevance"),
    [offset, setOffset] = useState(0);
  const [results, setResults] = useState<SearchResults>({
      items: [],
      total: 0,
      query: "",
    }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [mobileFilters, setMobileFilters] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    const p = new URLSearchParams({
      q: submitted,
      offset: String(offset),
      limit: "5",
      sort,
    });
    selectedTags.forEach((t) => p.append("tags", t));
    difficulty.forEach((value) => p.append("difficulty", String(value)));
    api<SearchResults>("/problems?" + p, "GET", undefined, c.signal)
      .then(setResults)
      .catch((e) => {
        if (e.name !== "AbortError") setError(message(e));
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [
    submitted,
    selectedTags,
    difficulty,
    sort,
    offset,
    revision,
    requestNumber,
  ]);

  useEffect(() => {
    if (!loading && offset > 0 && results.total <= offset) setOffset(0);
  }, [loading, offset, results.total]);
  const reset = () => {
    setSelectedTags([]);
    setDifficulty([]);
    setOffset(0);
  };
  const submitSearch = () => {
    setSubmitted(query);
    setOffset(0);
    setRequestNumber((number) => number + 1);
  };

  return {
    query,
    setQuery,
    submitted,
    setSubmitted,
    selectedTags,
    setSelectedTags,
    difficulty,
    setDifficulty,
    sort,
    setSort,
    offset,
    setOffset,
    results,
    loading,
    error,
    submitSearch,
    mobileFilters,
    setMobileFilters,
    reset,
    totalPages: Math.ceil(results.total / 5),
    currentPage: offset / 5 + 1,
  };
}
