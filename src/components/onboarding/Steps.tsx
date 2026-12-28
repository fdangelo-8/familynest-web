import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";

/** Step indicator of the onboarding: informative only, never focusable. */
export function Steps({
  current,
  total,
  centered = false,
}: {
  current: number;
  total: number;
  /** Centered in the bar (`.tacche-passi--centro`, invitation #879) */
  centered?: boolean;
}) {
  return (
    <div
      className={
        centered ? "tacche-passi tacche-passi--centro" : "tacche-passi"
      }
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current}
      aria-label={t(it.onboarding.stepLabel, { current, total })}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`tacche-passi__tacca${i < current ? " is-fatta" : ""}`}
        />
      ))}
    </div>
  );
}
