import { Search } from "lucide-react";
import { useState } from "react";
import type { Tag } from "../model/types";
export function TagSelector({
  tags,
  selected,
  onChange,
}: {
  tags: Tag[];
  selected: string[];
  onChange: (v: string[]) => void;
}) {
  const [query, setQuery] = useState("");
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
        {tags
          .filter((t) =>
            [t.name, ...t.synonyms].some((x) =>
              x.toLowerCase().includes(query.toLowerCase()),
            ),
          )
          .map((tag) => (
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
          ))}
      </div>
    </div>
  );
}
