import { LoaderCircle } from "lucide-react";
import styles from "./Preloader.module.css";
export function Preloader({ label = "Загружаем…" }: { label?: string }) {
  return (
    <div className={styles.root} role="status" aria-live="polite">
      <LoaderCircle size={26} className={styles.spinner} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
