"use client";

import { cx } from "../cx";

export type ToggleProps = {
  checked: boolean;
  /** Called right away: a switch has no Save button */
  onChange: (checked: boolean) => void;
  /** Required: the switch has no visible text */
  "aria-label": string;
  /** `id` of a help text that describes the switch */
  "aria-describedby"?: string;
  disabled?: boolean;
  /** Saving in progress (`aria-busy`): no style of its own, a second tap is the page's to ignore */
  busy?: boolean;
  /**
   * Cannot be used now but stays reachable by the keyboard (`aria-disabled`,
   * not `disabled`, so the focus is not lost): taps do nothing
   */
  inactive?: boolean;
  className?: string;
  "data-testid"?: string;
};

/** `role="switch"` button (`.toggle`). Click, Space and Enter toggle it. */
export function Toggle({
  checked,
  onChange,
  disabled,
  busy,
  inactive,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
  "data-testid": testId,
}: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      aria-busy={busy || undefined}
      aria-disabled={inactive || undefined}
      disabled={disabled}
      className={cx("toggle", className)}
      onClick={inactive ? undefined : () => onChange(!checked)}
      data-testid={testId}
    />
  );
}
