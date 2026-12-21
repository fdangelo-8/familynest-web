"use client";

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cx } from "../cx";

/** The balloon of an "impegno" shows after 400 ms of mouse over (A4c, #796). */
const IMPEGNO_DELAY_MS = 400;

type TooltipProps = {
  /** Icon variant: the name of the control. Impegno variant: the title. */
  label: string;
  /** Impegno variant only: optional second line, for example the time range */
  detail?: string;
  /**
   * `icona` (default): one line at the side of the control.
   * `impegno`: dark balloon with one or two lines, under the element (above
   * when there is no room), for titles that are cut off.
   */
  variant?: "icona" | "impegno";
  suppressed?: boolean;
  /** The control: a link or a button */
  children: ReactNode;
};

/**
 * Balloon with the name of an icon (`.fumetto`), at the side of the control.
 * It appears with the mouse over and with the focus from the keyboard; Esc
 * hides it and leaves the focus where it is (WCAG 1.4.13). It never takes the
 * focus and is only visual: the accessible name is on the control itself.
 *
 * The balloon is drawn in the body, outside the bar that holds the control:
 * a bar that scrolls clips what sticks out of it. Its place is written as
 * custom properties on the balloon, as the calendar of the date field does.
 * `suppressed`: the control already shows its name, no balloon.
 *
 * `variant="impegno"` (A4c, #796): title and optional `detail`, under the
 * element or above it if there is no room. It shows after 400 ms of mouse
 * over and at once with the focus; it is tied to the element with
 * `aria-describedby` while it is visible; with the finger (`data-gesto="tocco"`)
 * it never shows. The wrapper has no box of its own (`display: contents`), so
 * an element placed with `position: absolute` keeps its place.
 */
export function Tooltip({
  label,
  detail,
  variant = "icona",
  suppressed = false,
  children,
}: TooltipProps) {
  const impegno = variant === "impegno";
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const balloon = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const balloonId = useId();
  const visible = (hover || focus) && !dismissed && !suppressed;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Writes the place of the balloon from the place of the element. */
  const place = useCallback(() => {
    if (!anchor.current || !balloon.current) return;
    if (!impegno) {
      const rect = anchor.current.getBoundingClientRect();
      balloon.current.style.setProperty("--fumetto-x", `${rect.right}px`);
      balloon.current.style.setProperty(
        "--fumetto-y",
        `${rect.top + rect.height / 2}px`,
      );
      return;
    }
    // The wrapper has no box: the element is its first child.
    const target = anchor.current.firstElementChild ?? anchor.current;
    const rect = target.getBoundingClientRect();
    const box = balloon.current.getBoundingClientRect();
    const gap = parseFloat(
      getComputedStyle(balloon.current).getPropertyValue("--space-1"),
    );
    const below = window.innerHeight - rect.bottom >= box.height + gap;
    const left = Math.max(
      0,
      Math.min(rect.left, window.innerWidth - box.width),
    );
    const balloonEl = balloon.current;
    balloonEl.style.setProperty("--fumetto-x", `${left}px`);
    balloonEl.style.setProperty(
      "--fumetto-y",
      `${below ? rect.bottom : rect.top}px`,
    );
    balloonEl.style.setProperty(
      "--fumetto-dy",
      below ? "var(--space-1)" : "calc(-1 * var(--space-1))",
    );
    balloonEl.style.setProperty("--fumetto-ty", below ? "0%" : "-100%");
  }, [impegno]);

  useLayoutEffect(() => {
    if (visible) place();
  }, [visible, place]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDismissed(true);
    };
    // The balloon is fixed: when an area scrolls (also because the focus moved
    // into it) it follows the element; it goes away only when the element
    // leaves the window.
    const onScroll = () => {
      const target = anchor.current?.firstElementChild;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setDismissed(true);
        return;
      }
      place();
    };
    document.addEventListener("keydown", onKeyDown);
    if (impegno) window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (impegno) window.removeEventListener("scroll", onScroll, true);
    };
  }, [visible, impegno, place]);

  const onFocus = (event: FocusEvent<HTMLSpanElement>) => {
    // Only the focus that comes from the keyboard (a click does not show it).
    if (!event.target.matches(":focus-visible")) return;
    setDismissed(false);
    setFocus(true);
  };

  const onMouseEnter = () => {
    if (impegno) {
      // With the finger a tap opens the panel: no balloon.
      if (document.documentElement.dataset.gesto === "tocco") return;
      setDismissed(false);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setHover(true), IMPEGNO_DELAY_MS);
      return;
    }
    setDismissed(false);
    setHover(true);
  };

  const onMouseLeave = () => {
    window.clearTimeout(timer.current);
    setHover(false);
  };

  // The element points to the balloon while it is visible, keeping any
  // description it already has.
  let control = children;
  if (impegno && visible && isValidElement(children)) {
    const element = children as ReactElement<{ "aria-describedby"?: string }>;
    const own = element.props["aria-describedby"];
    control = cloneElement(element, {
      "aria-describedby": own ? `${own} ${balloonId}` : balloonId,
    });
  }

  return (
    <span
      ref={anchor}
      className={cx("fumetto-ancora", impegno && "fumetto-ancora--impegno")}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onFocus={onFocus}
      onBlur={() => setFocus(false)}
    >
      {control}
      {visible
        ? createPortal(
            impegno ? (
              <span
                className="fumetto-impegno"
                id={balloonId}
                role="tooltip"
                ref={balloon}
              >
                <span className="fumetto-impegno__titolo">{label}</span>
                {detail ? (
                  <span className="fumetto-impegno__dettaglio">{detail}</span>
                ) : null}
              </span>
            ) : (
              <span className="fumetto" aria-hidden="true" ref={balloon}>
                {label}
              </span>
            ),
            document.body,
          )
        : null}
    </span>
  );
}
