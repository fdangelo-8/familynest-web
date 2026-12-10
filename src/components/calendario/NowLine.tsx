"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * The line of the current time in a grid that starts at 8:00 (yellow, A5
 * #538). The position is a CSS variable set from here, never `style=`. With
 * `time` («15:52») the pill with the hour is drawn on the column of the hours
 * (`.linea-adesso__ora`, decoration: the label already says the time).
 */
export function NowLine({
  hours,
  label,
  time,
}: {
  hours: number;
  label: string;
  time?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    ref.current?.style.setProperty("--adesso-ore", String(hours));
  }, [hours]);
  return (
    <span
      ref={ref}
      className="linea-adesso"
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
