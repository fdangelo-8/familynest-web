"use client";

import { useId, type FormEvent, type KeyboardEvent, type Ref } from "react";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";

/** Trims the text and turns every run of spaces into a single space. */
export function cleanQuickText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export type QuickAddFieldProps = {
  /** Hidden label and name of the form; also the placeholder unless `placeholder` is given */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Called with the cleaned text on Enter, only if it is not empty */
  onSubmit: (text: string) => void;
  maxLength?: number;
  /** Forces the active look (empty state of Spesa) */
  active?: boolean;
  id?: string;
  name?: string;
  className?: string;
  "data-testid"?: string;
  /**
   * Casa 2.0 form (#813, S4, `.campo-rapido-2`): `telefono` is 56 px high
   * with no plus inside, `computer` is 48 px high with the plus on the left.
   * Without it the field is the old `.campo-rapido` (Spesa until it moves).
   */
  layout?: "telefono" | "computer";
  /** Placeholder different from the label («Cosa c'è da fare?») */
  placeholder?: string;
  /**
   * The key that brings the focus here («N»): drawn as `.tasto` while the
   * field has no focus, and marks the input with `data-tasto-nuovo` so that
   * the shortcut of the frame finds it (S7). The computer form only.
   */
  shortcutHint?: string;
  /** Ref of the `<input>`, to move the focus to it */
  inputRef?: Ref<HTMLInputElement>;
  /** Escape in the field (the page closes the field and moves the focus) */
  onEscape?: () => void;
};

/**
 * «Add on the fly» field: one line, Enter adds, the field stays open and
 * keeps the focus (the caller does not move it).
 */
export function QuickAddField({
  label,
  value,
  onChange,
  onSubmit,
  maxLength = 80,
  active,
  id,
  name,
  className,
  "data-testid": testId,
  layout,
  placeholder,
  shortcutHint,
  inputRef,
  onEscape,
}: QuickAddFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = cleanQuickText(value);
    if (!text) return;
    onSubmit(text);
    onChange("");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && onEscape) {
      event.preventDefault();
      onEscape();
    }
  };

  const input = (
    <input
      className={layout ? "campo-rapido-2__input" : "campo-rapido__input"}
      type="text"
      id={inputId}
      name={name}
      placeholder={placeholder ?? label}
      maxLength={maxLength}
      autoComplete="off"
      value={value}
      ref={inputRef}
      aria-keyshortcuts={layout === "computer" ? shortcutHint : undefined}
      data-tasto-nuovo={
        layout === "computer" && shortcutHint ? label : undefined
      }
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={handleKeyDown}
    />
  );

  if (layout) {
    return (
      <form
        className={cx("campo-rapido-2", `campo-rapido-2--${layout}`, className)}
        aria-label={label}
        onSubmit={handleSubmit}
        data-testid={testId}
      >
        {layout === "computer" ? (
          <Icon name="plus" className="campo-rapido-2__piu" />
        ) : null}
        <label className="visivamente-nascosto" htmlFor={inputId}>
          {label}
        </label>
        {input}
        {layout === "computer" && shortcutHint ? (
          <kbd className="tasto tasto--accanto" aria-hidden="true">
            {shortcutHint}
          </kbd>
        ) : null}
      </form>
    );
  }

  return (
    <form
      className={cx(
        "campo-rapido",
        (active || value !== "") && "campo-rapido--attivo",
        className,
      )}
      aria-label={label}
      onSubmit={handleSubmit}
      data-testid={testId}
    >
      <span className="campo-rapido__piu">
        <Icon name="plus" />
      </span>
      <label className="visivamente-nascosto" htmlFor={inputId}>
        {label}
      </label>
      {input}
      <span />
    </form>
  );
}
