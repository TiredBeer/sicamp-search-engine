import { Check, X } from "lucide-react";

export type FilterState = "neutral" | "required" | "excluded";

const nextState: Record<FilterState, FilterState> = {
  neutral: "required",
  required: "excluded",
  excluded: "neutral",
};

const stateLabel: Record<FilterState, string> = {
  neutral: "Безразлично",
  required: "Обязательно",
  excluded: "Исключить",
};

export function FilterCheckboxIcon({ state }: { state: FilterState }) {
  return (
    <span className={`filter-checkbox-icon ${state}`} aria-hidden="true">
      {state === "required" && <Check size={11} />}
      {state === "excluded" && <X size={11} />}
    </span>
  );
}

export function FilterCheckbox({
  label,
  state,
  onChange,
}: {
  label: string;
  state: FilterState;
  onChange: (state: FilterState) => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      className={`filter-checkbox ${state}`}
      aria-checked={state === "excluded" ? "mixed" : state === "required"}
      aria-label={`${label}: ${stateLabel[state]}`}
      title={`${stateLabel[state]}. Следующее состояние: ${stateLabel[nextState[state]]}`}
      onClick={() => onChange(nextState[state])}
    >
      <FilterCheckboxIcon state={state} />
      <span>{label}</span>
    </button>
  );
}
