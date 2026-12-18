import { Search } from "lucide-react";
import { useState } from "react";
import { FilterCheckbox, type FilterState } from "../../../shared/ui";
import type { Tag } from "../model/types";

type TagSelectorProps = {
  tags: Tag[];
  selected: string[];
} & (
  | {
      onChange: (v: string[]) => void;
      excluded?: never;
      onFilterChange?: never;
    }
  | {
      excluded: string[];
      onFilterChange: (tag: string, state: FilterState) => void;
      onChange?: never;
    }
);

export function TagSelector({
  tags,
  selected,
  onChange,
  excluded,
  onFilterChange,
}: TagSelectorProps) {
  const [query, setQuery] = useState("");
  const visibleTags = tags.filter((t) =>
    [t.name, ...t.synonyms].some((x) =>
      x.toLowerCase().includes(query.toLowerCase()),
    ),
  );
  if (onFilterChange) {
    const active = new Set([...selected, ...excluded]);
    visibleTags.sort(
      (a, b) => Number(active.has(b.name)) - Number(active.has(a.name)),
    );
  }
  return (
    <div className="tag-selector">
      <div className="mini-search">
        <Search size={15} />
        <input
          aria-label="Найти тег"
          placeholder="Найти тег или синоним"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="tag-options">
        {visibleTags.map((tag) =>
          onFilterChange ? (
            <FilterCheckbox
              key={tag.id}
              label={tag.name}
              state={
                excluded.includes(tag.name)
                  ? "excluded"
                  : selected.includes(tag.name)
                    ? "required"
                    : "neutral"
              }
              onChange={(state) => onFilterChange(tag.name, state)}
            />
          ) : (
            <label key={tag.id}>
              <input
                type="checkbox"
                checked={selected.includes(tag.name)}
                onChange={() =>
                  onChange(
                    selected.includes(tag.name)
                      ? selected.filter((x) => x !== tag.name)
                      : [...selected, tag.name],
                  )
                }
              />
              <span>{tag.name}</span>
            </label>
          ),
        )}
      </div>
    </div>
  );
}
