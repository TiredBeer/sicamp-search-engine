import { ArrowLeft } from "lucide-react";
import React, { useEffect } from "react";
import { cx } from "../../../shared/lib";
import styles from "./Editor.module.css";

export function EditorLayout({
  title,
  children,
  close,
  busy = false,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  useEffect(() => {
    const previous = document.documentElement.style.overflow;
    const bodyPrevious = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previous;
      document.body.style.overflow = bodyPrevious;
    };
  }, []);
  return (
    <div className={cx(styles, "editor-page")}>
      <div className={cx(styles, "editor-container")}>
        <button className={cx(styles, "back-link")} onClick={close}>
          <ArrowLeft size={16} />
          {title === "Добавить задачу" ? "Все задачи" : "К задаче"}
          <span>/</span>
          {title.startsWith("Редактировать")
            ? "Редактирование"
            : title.includes("решени")
              ? "Новое решение"
              : "Новая задача"}
        </button>
        <div className={cx(styles, "editor-layout")}>
          <div>
            <div className={cx(styles, "modal-head")}>
              <h1>{title}</h1>
              <div className={cx(styles, "actions")}>
                <button
                  className={cx(styles, "btn secondary")}
                  onClick={close}
                  disabled={busy}
                >
                  Отмена
                </button>
                <button
                  className={cx(styles, "btn primary")}
                  type="submit"
                  disabled={busy}
                  form={
                    title.includes("решени")
                      ? "solution-editor"
                      : "problem-editor"
                  }
                >
                  Сохранить {title.includes("решени") ? "решение" : "задачу"}
                </button>
              </div>
            </div>
            {children}
          </div>
          <aside className={cx(styles, "editor-aside")}>
            <h3>
              {title.includes("решени")
                ? "Если решение сгенерировано"
                : "Обязательные поля"}
            </h3>
            <p>
              {title.includes("решени")
                ? "Отметьте «Сгенерировано LLM»."
                : "Название, условие."}
            </p>
            <h3>
              {title.includes("решени")
                ? "Если нужный тег не нашёлся"
                : "Решения необязательны"}
            </h3>
            <p>
              {title.includes("решени")
                ? "Добавьте тег к решению. Чтобы применить новый тег к другим задачам, запустите обновление тегов в банке задач."
                : "Можно сохранить задачу и добавить решение позже."}
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
