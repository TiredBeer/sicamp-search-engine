export function Badge({ value }: { value: number | null }) {
  return (
    <span
      className={`difficulty ${value == null ? "none" : value <= 3 ? "easy" : value <= 6 ? "medium" : "hard"}`}
    >
      <span />
      {value == null ? "Не задана" : `${value} из 10`}
    </span>
  );
}
