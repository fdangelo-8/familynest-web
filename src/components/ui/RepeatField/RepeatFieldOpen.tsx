"use client";

import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { repeatText, toRecurrence } from "@/lib/deadline-recurrence";
import { it } from "@/lib/i18n/messages/it";
import { REPEAT_EVERY_N_DAYS, REPEAT_OPTIONS } from "@/lib/repeat-options";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";
import { useEscapeLayer } from "../overlay";

const text = it.deadlines;

export type RepeatFieldOpenProps = {
  /** A `value` of `REPEAT_OPTIONS.deadline` */
  value: string;
  onChange: (value: string) => void;
  /** With «Ogni … giorni»: the number written (as text) */
  days: string;
  onDaysChange: (days: string) => void;
  /** Error of the number, under the box */
  daysError?: string;
  /**
   * Count of the refused submits: each new one with `daysError` opens the
   * choices, which can then be closed as usual
   */
  errorAttempt?: number;
  disabled?: boolean;
  /** `id` of the number field (the page moves the focus to it) */
  daysId?: string;
};

/**
 * «Si ripete» that opens in place (`.scelta-aperta`, A9 #542): a button with
 * the value, then native radios. One of the five fixed choices closes and gives
 * the focus back to the head; «Ogni … giorni» stays open with the focus in the
 * number. Esc closes.
 */
export function RepeatFieldOpen({
  value,
  onChange,
  days,
  onDaysChange,
  daysError,
  errorAttempt = 0,
  disabled,
  daysId,
}: RepeatFieldOpenProps) {
  const id = useId();
  const listId = `${id}-scelte`;
  const errorId = `${id}-errore`;
  const headRef = useRef<HTMLButtonElement>(null);
  const numberRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [seenAttempt, setSeenAttempt] = useState(errorAttempt);
  if (errorAttempt !== seenAttempt) {
    setSeenAttempt(errorAttempt);
    if (daysError) setOpen(true);
  }
  const shown = !disabled && open;

  // Typing or tapping in the number chooses «Ogni … giorni»; the focus alone
  // (Tab) changes nothing (WCAG 3.2.1).
  const chooseDays = () => {
    if (value !== REPEAT_EVERY_N_DAYS) onChange(REPEAT_EVERY_N_DAYS);
  };

  const close = () => {
    setOpen(false);
    headRef.current?.focus();
  };
  useEscapeLayer(shown, close);

  const choose = (next: string) => {
    onChange(next);
    if (next === REPEAT_EVERY_N_DAYS) numberRef.current?.focus();
    else close();
  };

  // A tap chooses and closes. The clicks made by the keyboard (arrows) have no
  // `detail`: they only choose, through `onChange` of the radio.
  const onTap = (next: string) => (event: MouseEvent) => {
    if (event.detail === 0) return;
    event.preventDefault();
    choose(next);
  };
  const onKey = (next: string) => (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    choose(next);
  };

  const radio = (next: string, label?: string) => (
    <input
      type="radio"
      className="visivamente-nascosto"
      name={id}
      id={`${id}-${next}`}
      value={next}
      aria-label={label}
      checked={value === next}
      onChange={() => onChange(next)}
      onKeyDown={onKey(next)}
    />
  );
  const mark = (next: string) =>
    value === next ? (
      <span className="scelta__radio" aria-hidden="true" />
    ) : null;

  // The head says the number as written, also a wrong one («Ogni 400 giorni»).
  const written = /^\d+$/.test(days.trim()) ? Number(days.trim()) : null;
  const current = repeatText(toRecurrence(value), written);

  return (
    <div className="scelta-campo">
      <div className="scelta-aperta">
        <button
          ref={headRef}
          type="button"
          className="scelta-aperta__testa"
          aria-expanded={shown}
          aria-controls={listId}
          disabled={disabled}
          onClick={() => setOpen((before) => !before)}
        >
          <span className="scelta-aperta__testo">
            <span className="scelta-aperta__etichetta">{text.rowRepeat}</span>
            <span className="scelta-aperta__valore">{current}</span>
          </span>
          {shown ? null : <span className="btn-link">{it.change}</span>}
        </button>
        <fieldset id={listId} className="scelta-aperta__scelte" hidden={!shown}>
          <legend className="visivamente-nascosto">{text.rowRepeat}</legend>
          {REPEAT_OPTIONS.deadline.map((option) =>
            option.value === REPEAT_EVERY_N_DAYS ? (
              <div
                key={option.value}
                className={cx(
                  "scelta-aperta__voce",
                  value === option.value && "scelta-aperta__voce--scelta",
                )}
              >
                {radio(option.value, text.daysChoice)}
                <label
                  htmlFor={`${id}-${option.value}`}
                  onClick={onTap(option.value)}
                >
                  {text.daysBefore}
                </label>
                <input
                  ref={numberRef}
                  id={daysId}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  className={cx(
                    "scelta-aperta__numero",
                    daysError && "scelta-aperta__numero--errore",
                  )}
                  aria-label={text.daysField}
                  aria-invalid={daysError ? true : undefined}
                  aria-describedby={daysError ? errorId : undefined}
                  value={days}
                  onClick={chooseDays}
                  onChange={(event) => {
                    chooseDays();
                    onDaysChange(event.target.value);
                  }}
                />
                <label
                  htmlFor={`${id}-${option.value}`}
                  onClick={onTap(option.value)}
                >
                  {text.daysAfter}
                </label>
                {mark(option.value)}
              </div>
            ) : (
              <label
                key={option.value}
                className={cx(
                  "scelta-aperta__voce",
                  value === option.value && "scelta-aperta__voce--scelta",
                )}
                onClick={onTap(option.value)}
              >
                {radio(option.value)}
                <span>{option.label}</span>
                {mark(option.value)}
              </label>
            ),
          )}
        </fieldset>
      </div>
      {daysError ? (
        <p className="campo__errore" id={errorId}>
          <Icon name="triangle-alert" size="s" />
          {daysError}
        </p>
      ) : null}
    </div>
  );
}
