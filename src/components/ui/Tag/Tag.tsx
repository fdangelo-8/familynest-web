import type { ReactNode } from "react";
import { cx } from "../cx";

export type TagProps = {
  children: ReactNode;
  /**
   * `quieta` (R6, #865): grey background and secondary text, for a state that
   * is not an alert («Prenotato»). The base label has a white background that
   * does not show on a white page.
   */
  variant?: "default" | "allerta" | "insieme" | "scura" | "quieta";
  small?: boolean;
  className?: string;
  "data-testid"?: string;
};

/** Text label (`.etichetta`). Never clickable. */
export function Tag({
  children,
  variant = "default",
  small,
  className,
  "data-testid": testId,
}: TagProps) {
  return (
    <span
      className={cx(
        "etichetta",
        variant !== "default" && `etichetta--${variant}`,
        small && "etichetta--piccola",
        className,
      )}
      data-testid={testId}
    >
      {children}
    </span>
  );
}
