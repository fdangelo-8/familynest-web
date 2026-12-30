"use client";

import {
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type Ref,
} from "react";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isPasswordLengthValid,
} from "@/lib/auth/password";
import { it } from "@/lib/i18n/messages/it";
import { cx } from "../cx";
import { Icon } from "../Icon/Icon";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

export type PasswordFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "className" | "children" | "type" | "value" | "autoComplete"
> & {
  /** Required visible label, linked to the control */
  label: string;
  /** Always controlled: the rules read it while the person types */
  value: string;
  /**
   * `current-password` to sign in, `new-password` to register or change it,
   * `off` for the secret of another service (the app password of Apple, #36):
   * the browser neither offers nor saves the password of this app.
   */
  autoComplete: "current-password" | "new-password" | "off";
  /** Error text. The page decides when to show it (after submit, not while typing). */
  error?: string;
  /** Shows the visible rule «Da 8 a 72 caratteri» under the field */
  rules?: boolean;
  /**
   * Password shown as text. Optional: without it the field keeps its own
   * state. A page passes it to hide the password again on submit, when the
   * mode changes or when the screen changes.
   */
  shown?: boolean;
  onShownChange?: (shown: boolean) => void;
  /** Ref of the `<input>`, to move the focus to the first wrong field */
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
  /** Set by `FieldGroup`: the field loses its own box. Do not pass it by hand. */
  grouped?: boolean;
  /** Set by `FieldGroup`: id of the error text under the block. Do not pass it by hand. */
  groupErrorId?: string;
};

/**
 * Password field with show/hide button and, optionally, the visible rule
 * (#327). One `<input>` only: the type switches between `password` and `text`.
 */
export function PasswordField({
  label,
  value,
  autoComplete,
  error,
  rules,
  shown,
  onShownChange,
  inputRef,
  className,
  grouped,
  groupErrorId,
  id,
  ...rest
}: PasswordFieldProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const errorId = error ? (groupErrorId ?? `${inputId}-errore`) : undefined;
  const rulesId = rules ? `${inputId}-regole` : undefined;
  // A page can add its own description (the hint under a group of fields).
  const describedBy =
    [errorId, rulesId, rest["aria-describedby"]].filter(Boolean).join(" ") ||
    undefined;
  const [ownShown, setOwnShown] = useState(false);
  const visible = shown ?? ownShown;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const fulfilled = isPasswordLengthValid(value);

  function toggle() {
    const next = !visible;
    if (shown === undefined) setOwnShown(next);
    onShownChange?.(next);
    // Safari does not focus a button on click: the focus stays on the toggle.
    toggleRef.current?.focus();
  }

  return (
    <div
      className={cx(
        "campo",
        error && "campo--errore",
        grouped && "campo--unito",
        rest.placeholder !== undefined && "campo--alto",
        className,
      )}
    >
      <div className="campo__scatola campo-password">
        <input
          placeholder=" "
          {...rest}
          ref={inputRef}
          id={inputId}
          className="campo__input"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          spellCheck={false}
          autoCapitalize="none"
          {...(autoComplete === "new-password"
            ? { passwordrules: "minlength: 8; maxlength: 72;" }
            : {})}
          value={value}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
        />
        <label className="campo__etichetta" htmlFor={inputId}>
          {label}
        </label>
        <button
          ref={toggleRef}
          type="button"
          className="campo-password__mostra"
          aria-label={it.showPassword}
          aria-pressed={visible}
          aria-controls={inputId}
          disabled={rest.disabled}
          onClick={toggle}
        >
          <Icon name={visible ? "eye-off" : "eye"} />
        </button>
      </div>
      {error && !groupErrorId ? (
        <p className="campo__errore" id={errorId}>
          <Icon name="triangle-alert" size="s" />
          {error}
        </p>
      ) : null}
      {rules ? (
        <ul className="regole-password" id={rulesId}>
          <li
            className={cx(
              "regole-password__regola",
              fulfilled && "regole-password__regola--rispettata",
            )}
          >
            {fulfilled ? (
              <Icon name="check" size="s" />
            ) : (
              <span className="regole-password__segno" aria-hidden="true" />
            )}
            {`Da ${PASSWORD_MIN_LENGTH} a ${PASSWORD_MAX_LENGTH} caratteri`}
            {fulfilled ? <VisuallyHidden>, fatto</VisuallyHidden> : null}
          </li>
        </ul>
      ) : null}
    </div>
  );
}
