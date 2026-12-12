export const message = (error: unknown) =>
  error instanceof Error ? error.message : "Произошла ошибка";
export const solutionCount = (n: number) =>
  n === 0
    ? "Нет решений"
    : `${n} ${n % 10 === 1 && n % 100 !== 11 ? "решение" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "решения" : "решений"}`;
export const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
  });
export const cx = (styles: Record<string, string>, classes: string) =>
  classes
    .split(/\s+/)
    .map((name) => styles[name] || name)
    .join(" ");
