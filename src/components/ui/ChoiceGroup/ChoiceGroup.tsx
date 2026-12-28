"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";

export type ChoiceOption = {
  value: string;
  title: string;
  /** One line of explanation (cards only) */
  line?: string;
  icon?: IconName;
  /**
   * Cards only (A21 #554 §11.1): a drawing of circles on the right in place of
   * the tick (`.scelta--disegno`). Enter does not choose.
   */
  figure?: "solo" | "coppia" | "famiglia" | "coinquilini";
  /**
   * This answer cannot be chosen now: the card stays visible with
   * `aria-disabled="true"`, a tap does nothing, arrows skip it and it has no
   * tab stop (unless it is the current choice). The page writes the reason in
   * `line`.
   */
  disabled?: boolean;
};

export type ChoiceGroupProps = {
  /** Accessible name of the group: the question */
  label: string;
  /** Chosen answer, or `null` when none is chosen */
  value: string | null;
  onChange: (value: string) => void;
  options: readonly ChoiceOption[];
  /**
   * `cards`: cards in a column with icon, title and a line (A, when a line of
   * explanation is needed). `tiles`: two-column tiles with icon and one word
   * (B, when one word is enough or with more than five answers).
   */
  variant?: "cards" | "tiles";
  /** Error text under the group, with a sign and words */
  error?: string;
  disabled?: boolean;
  /** Saving the choice (`aria-busy` on the group, no style of its own) */
  busy?: boolean;
  /**
   * In a sheet or a dialog: the focus starts on the chosen answer (or the
   * first that can be chosen) in place of the X (`data-autofocus`).
   */
  initialFocus?: boolean;
  /** Id of a note that explains the group, besides the error */
  "aria-describedby"?: string;
  className?: string;
  "data-testid"?: string;
};

/** Circles of each drawing: `l` 24 px, `s` 16 px, `x` 18 px */
const FIGURE_CIRCLES = {
  solo: ["l"],
  coppia: ["l", "l"],
  famiglia: ["l", "l", "s", "s"],
  coinquilini: ["x", "x", "x"],
} as const;

/**
 * Choose **one** answer, in place of boxes and radio circles (`.scelta`,
 * `.tessere-scelta`). It behaves like a group of radio buttons: one tab stop
 * (the chosen answer, or the first), arrows move the focus and the choice,
 * in a loop, Space chooses. The chosen one has a thicker ink border, a
 * slightly darker background and a tick in a filled circle, so it is clear
 * without colour. With more than five answers use `tiles`; the segmented
 * control is only for switching views.
 */
export function ChoiceGroup({
  label,
  value,
  onChange,
  options,
  variant = "cards",
  error,
  disabled,
  busy,
  initialFocus,
  "aria-describedby": noteId,
  className,
  "data-testid": testId,
}: ChoiceGroupProps) {
  const id = useId();
  const errorId = error ? `${id}-errore` : undefined;
  const describedBy = [noteId, errorId].filter(Boolean).join(" ") || undefined;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const checkedIndex = options.findIndex((option) => option.value === value);
  const firstEnabled = options.findIndex((option) => !option.disabled);
  // The current choice keeps the tab stop even when disabled, so a group of
  // disabled answers is still reachable and announced.
  const tabStop = checkedIndex >= 0 ? checkedIndex : firstEnabled;

  const move = (from: number, step: 1 | -1) => {
    const count = options.length;
    // Skip the disabled answers, in a loop.
    for (let i = 1; i <= count; i += 1) {
      const next = (from + step * i + count * i) % count;
      const option = options[next];
      if (!option || option.disabled) continue;
      if (next === from) return;
      onChange(option.value);
      refs.current[next]?.focus();
      return;
    }
  };

  const onKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      move(index, 1);
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      move(index, -1);
    } else if (event.key === "Enter" && options[index]?.figure) {
      // Enter never chooses inside the group of the first start (§15).
      event.preventDefault();
    }
  };

  const tiles = variant === "tiles";

  return (
    <div className="scelta-campo">
      <div
        className={cx(tiles ? "tessere-scelta" : "gruppo-scelte", className)}
        role="radiogroup"
        aria-label={label}
        aria-busy={busy || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        data-testid={testId}
      >
        {options.map((option, index) => (
          <button
            key={option.value}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            className={
              tiles
                ? "tessera-scelta"
                : cx("scelta", option.figure && "scelta--disegno")
            }
            aria-checked={option.value === value}
            tabIndex={index === tabStop ? 0 : -1}
            disabled={disabled}
            aria-disabled={option.disabled || undefined}
            // A disabled button cannot take the focus: the sheet then falls
            // back to its first control.
            data-autofocus={
              initialFocus && !disabled && index === tabStop ? "" : undefined
            }
            onClick={() => {
              if (option.disabled) return;
              onChange(option.value);
            }}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {option.icon ? <Icon name={option.icon} size="l" /> : null}
            {tiles ? (
              option.title
            ) : (
              <span>
                <span className="scelta__titolo">{option.title}</span>
                {option.line ? (
                  <span className="scelta__info">{option.line}</span>
                ) : null}
              </span>
            )}
            {option.figure ? (
              <span className="scelta__disegno" aria-hidden="true">
                <span className={`cerchi-casa cerchi-casa--${option.figure}`}>
                  {FIGURE_CIRCLES[option.figure].map((size, i) => (
                    <span
                      key={i}
                      className={`cerchi-casa__cerchio cerchi-casa__cerchio--${size}`}
                    />
                  ))}
                </span>
              </span>
            ) : (
              <span className="scelta__radio" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      {error ? (
        <p className="campo__errore" id={errorId}>
          <Icon name="triangle-alert" size="s" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
