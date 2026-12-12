import { Sparkles } from "lucide-react";
import type { Solution } from "../../../entities/solution";
import { Chips } from "../../../entities/tag";
import { Badge, Modal } from "../../../shared/ui";

export function SolutionView({
  solution: viewSolution,
  close,
}: {
  solution: Solution;
  close: () => void;
}) {
  return (
    <Modal
      title={viewSolution.key_idea || "Решение"}
      close={() => close()}
      wide
    >
      <div className="modal-content solution-view">
        <div className="solution-meta">
          Время {viewSolution.complexity.time || "—"} · Память{" "}
          {viewSolution.complexity.memory || "—"}
          {viewSolution.source === "llm" && (
            <span className="llm-label">
              <Sparkles size={13} />
              Сгенерировано LLM
            </span>
          )}
        </div>
        <div className="tag-line">
          <Chips names={viewSolution.tags} />
        </div>
        <p>
          Сложность: <Badge value={viewSolution.difficulty} />
        </p>
        {viewSolution.sketch && (
          <p className="pre-wrap">{viewSolution.sketch}</p>
        )}
        {viewSolution.difficulty_reason && (
          <p className="muted">{viewSolution.difficulty_reason}</p>
        )}
        {viewSolution.facts.map((f, i) => (
          <p key={i}>
            {f.name && <strong>{f.name}: </strong>}
            {f.statement}
          </p>
        ))}
        {!!viewSolution.reduction.length && (
          <ol>
            {viewSolution.reduction.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
        )}
        {!!viewSolution.prerequisite.length && (
          <p>Нужно знать: {viewSolution.prerequisite.join(", ")}</p>
        )}
        <h3>Код</h3>
        {viewSolution.code ? (
          <pre className="source-code">{viewSolution.code}</pre>
        ) : (
          <p className="muted">Исходный код не добавлен</p>
        )}
        {viewSolution.origin && (
          <p className="muted">Источник: {viewSolution.origin}</p>
        )}
      </div>
    </Modal>
  );
}
