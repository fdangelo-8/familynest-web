"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { ChipGroup } from "../ui/Chip/Chip";

const STEPS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * A single choice made of `Chip radio`: a `radiogroup` where the arrows move
 * the choice from one chip to the next, as in a native group of radios.
 */
export function RadioChips({
  label,
  describedBy,
  children,
}: {
  label: string;
  describedBy?: string;
  children: ReactNode;
}) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = STEPS[event.key];
    if (step === undefined) return;
    const radios = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="radio"]:not(:disabled)',
      ),
    );
    const index = radios.findIndex((radio) => radio === document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const next = radios[(index + step + radios.length) % radios.length];
    next?.focus();
    next?.click();
  }

  return (
    // The keys of the arrows are caught here, on the way up from the chips
    <div onKeyDown={onKeyDown}>
      <ChipGroup
        className="fila-pastiglie"
        role="radiogroup"
        aria-label={label}
        aria-describedby={describedBy}
      >
        {children}
      </ChipGroup>
    </div>
  );
}
