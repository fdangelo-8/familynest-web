"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { useEscapeLayer } from "../overlay";

export type MenuItem = {
  key: string;
  label: string;
  checked: boolean;
  /** Before the label, for example the circle of a person */
  leading?: ReactNode;
};

export type MenuProps = {
  /** Visible text of the button, and accessible name of the menu */
  label: string;
  menuLabel: string;
  items: ReadonlyArray<MenuItem>;
  /**
   * `checkbox`: several rows can be checked and the menu stays open.
   * `radio`: one row, the choice closes the menu.
   */
  type: "checkbox" | "radio";
  onSelect: (key: string) => void;
  buttonClassName?: string;
  /** Accessible name of the button when the visible word is not enough */
  "aria-label"?: string;
  /** Icon after the text (`arrow-down`) */
  icon?: IconName;
  /** The menu opens towards the left of the button */
  alignEnd?: boolean;
  "data-testid"?: string;
};

/**
 * Menu made of rows with a tick (A4c, #671): «Chi vedo» (checkbox) and «Quale
 * settimana» (radio). Rows are 44 px high (48 with a finger). Up, down, Home
 * and End move, Space and Enter choose, Esc closes and gives the focus back to
 * the button; Tab and a click outside close it.
 */
export function Menu({
  label,
  menuLabel,
  items,
  type,
  onSelect,
  buttonClassName = "btn-quieto btn--piccolo",
  "aria-label": ariaLabel,
  icon,
  alignEnd = false,
  "data-testid": testId,
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const close = useCallback((giveFocusBack: boolean) => {
    setOpen(false);
    if (giveFocusBack) button.current?.focus();
  }, []);
  useEscapeLayer(open, () => close(true));

  const rows = () =>
    Array.from(
      list.current?.querySelectorAll<HTMLButtonElement>("[role^=menuitem]") ??
        [],
    );

  // The focus goes to the chosen row (radio) or to the first one.
  useEffect(() => {
    if (!open) return;
    const all = rows();
    const chosen =
      type === "radio"
        ? all.find((row) => row.getAttribute("aria-checked") === "true")
        : undefined;
    (chosen ?? all[0])?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, type]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      close(false);
      return;
    }
    const all = rows();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    let next: number | null = null;
    if (event.key === "ArrowDown") next = (at + 1) % all.length;
    else if (event.key === "ArrowUp") next = (at - 1 + all.length) % all.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = all.length - 1;
    if (next === null) return;
    event.preventDefault();
    all[next]?.focus();
  };

  return (
    <span className="menu-righe" ref={root}>
      <button
        ref={button}
        type="button"
        className={buttonClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        data-testid={testId}
      >
        <span className="btn__testo">{label}</span>
        {icon ? <Icon name={icon} size="s" /> : null}
      </button>
      {open ? (
        <div
          ref={list}
          id={menuId}
          role="menu"
          aria-label={menuLabel}
          className={cx(
            "menu-righe__elenco",
            alignEnd && "menu-righe__elenco--fine",
          )}
          onKeyDown={onKeyDown}
        >
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              tabIndex={-1}
              role={type === "radio" ? "menuitemradio" : "menuitemcheckbox"}
              aria-checked={item.checked}
              className="menu-righe__voce"
              onClick={() => {
                onSelect(item.key);
                if (type === "radio") close(true);
              }}
            >
              {item.leading}
              <span className="menu-righe__testo">{item.label}</span>
              <span className="menu-righe__spunta" aria-hidden="true">
                {item.checked ? <Icon name="check" size="s" /> : null}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}
