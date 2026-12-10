"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * The line of the current time in a grid that starts at 8:00. The position is
 * a CSS variable set from here, never `style=`. By default the red line with
 * the dot. With `variant="giorno"` (A5, #538) the yellow line of 2 px
 * (`.linea-adesso--giorno`); with `time` («15:52») also the pill with the hour
 * on the column of the hours (`.linea-adesso__ora`, decoration: the label
 * already says the time).
 */
export function NowLine({
  hours,
  label,
  time,
  variant,
}: {
  hours: number;
  label: string;
  time?: string;
  variant?: "giorno";
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    ref.current?.style.setProperty("--adesso-ore", String(hours));
  }, [hours]);
  return (
    <span
      ref={ref}
      className={
        variant === "giorno"
          ? "linea-adesso linea-adesso--giorno"
          : "linea-adesso"
      }
      role="img"
      aria-label={label}
      data-testid="linea-adesso"
    >
      {time ? (
        <span className="linea-adesso__ora" aria-hidden="true">
          {time}
        </span>
      ) : null}
    </span>
  );
}
