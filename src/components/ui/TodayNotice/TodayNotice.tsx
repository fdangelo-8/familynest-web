"use client";

import Link from "next/link";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { it } from "@/lib/i18n/messages/it";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { IconButton } from "../IconButton/IconButton";

type Phase = "shown" | "leaving" | "away" | "back" | "done";

export type TodayNoticeProps = {
  /** Sprite icon of the small row (`house`, `user-plus`) */
  icon: IconName;
  /** Small row next to the icon («Sei in Casa Bianchi», «In casa») */
  label: string;
  title: string;
  text?: ReactNode;
  /** Optional quiet link under the text («Guarda chi c'è») */
  action?: { label: string; href: string };
  /**
   * Shows the X when given. Saves the closing: called after the exit (200 ms)
   * and after `onClosed`. `false` (or a rejection) means it was not saved: the
   * notice comes back where it was, with a fade, and the page shows its own
   * error. The page removes the notice from its data once this succeeds.
   */
  onClose?: () => boolean | void | Promise<boolean | void>;
  /**
   * Called when the exit is over and the notice has left the flow, whatever
   * the result of the saving (which may still be running): the page moves
   * the focus here (the `h1`). The focus stays there if saving fails.
   */
  onClosed?: () => void;
  /** The X is inactive (no connection) */
  disabled?: boolean;
  /** `id` of the notice that explains why the X is inactive */
  disabledReasonId?: string;
  /** Accessible name of the X (default «Chiudi») */
  closeLabel?: string;
  className?: string;
  "data-testid"?: string;
};

/** Reads a time token such as `200ms` or `0.15s` from a computed style. */
function toMilliseconds(value: string): number {
  const first = value.split(",")[0]?.trim() ?? "";
  const n = Number.parseFloat(first);
  if (Number.isNaN(n)) return 0;
  return first.endsWith("ms") ? n : n * 1000;
}

/**
 * Motion of the notice, read from the tokens: `--durata-rapida` and `--curva`,
 * and with reduced motion the fade of `--durata-salto` with no movement.
 */
function motionTokens() {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = getComputedStyle(document.documentElement);
  const duration = toMilliseconds(root.getPropertyValue("--durata-rapida"));
  const fade = toMilliseconds(root.getPropertyValue("--durata-salto"));
  return {
    reduce,
    duration,
    exit: reduce ? fade : duration,
    easing: root.getPropertyValue("--curva").trim() || "ease",
  };
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

type Moved = { element: HTMLElement; top: number };

/**
 * Box under the counts of Oggi (`.riquadro-cima`): «Sei in», «È ancora tutto
 * da riempire», «In casa» and the morning summary. It owns the X, the
 * inactive state, the exit and the return; the page gives texts, icon,
 * action and the callbacks.
 */
export function TodayNotice({
  icon,
  label,
  title,
  text,
  action,
  onClose,
  onClosed,
  disabled,
  disabledReasonId,
  closeLabel = it.close,
  className,
  "data-testid": testId,
}: TodayNoticeProps) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  const busy = useRef(false);
  const moved = useRef<Moved[]>([]);
  const [phase, setPhase] = useState<Phase>("shown");

  // The latest callback, so a new function from the page never re-runs the effect
  const closedRef = useRef(onClosed);
  useLayoutEffect(() => {
    closedRef.current = onClosed;
  }, [onClosed]);

  const saveRef = useRef(onClose);
  useLayoutEffect(() => {
    saveRef.current = onClose;
  }, [onClose]);

  // Once the exit is over the notice leaves the flow: whatever sat under it
  // rises to its place with `transform` only (never animating the height),
  // the page moves the focus, and only then the closing is saved. If saving
  // fails the notice comes back with a fade and the focus stays where the
  // page put it.
  useLayoutEffect(() => {
    if (phase !== "away") return;
    const { duration, easing, reduce } = motionTokens();
    if (!reduce && duration > 0) {
      for (const { element, top } of moved.current) {
        const delta = top - element.getBoundingClientRect().top;
        if (delta === 0) continue;
        element.animate(
          [{ transform: `translateY(${delta}px)` }, { transform: "none" }],
          { duration, easing },
        );
      }
    }
    moved.current = [];
    closedRef.current?.();
    void (async () => {
      let saved = false;
      try {
        saved = (await saveRef.current?.()) !== false;
      } catch {
        saved = false;
      }
      busy.current = false;
      setPhase(saved ? "done" : "back");
    })();
  }, [phase]);

  async function close() {
    const element = ref.current;
    if (!onClose || disabled || busy.current || !element) return;
    busy.current = true;
    setPhase("leaving");
    // From the tokens, never from this element: after a failure it carries
    // `--ritorno`, which has no transition.
    await wait(motionTokens().exit);
    const below: Moved[] = [];
    for (
      let next = element.nextElementSibling;
      next;
      next = next.nextElementSibling
    ) {
      if (next instanceof HTMLElement) {
        below.push({ element: next, top: next.getBoundingClientRect().top });
      }
    }
    moved.current = below;
    setPhase("away");
  }

  if (phase === "away" || phase === "done") return null;

  return (
    <section
      ref={ref}
      className={cx(
        "riquadro-cima",
        phase === "leaving" && "riquadro-cima--uscita",
        phase === "back" && "riquadro-cima--ritorno",
        className,
      )}
      aria-labelledby={titleId}
      data-testid={testId}
    >
      <p className="riquadro-cima__sopra">
        <Icon name={icon} className="riquadro-cima__icona" />
        <span className="riquadro-cima__etichetta">{label}</span>
      </p>
      <h2 className="riquadro-cima__titolo" id={titleId}>
        {title}
      </h2>
      {text ? <p className="riquadro-cima__testo">{text}</p> : null}
      {action ? (
        <Link href={action.href} className="btn-tenue riquadro-cima__azione">
          {action.label}
        </Link>
      ) : null}
      {onClose ? (
        <IconButton
          icon="x"
          className="btn-icona--nudo riquadro-cima__chiudi"
          aria-label={closeLabel}
          aria-describedby={
            disabled && disabledReasonId
              ? `${titleId} ${disabledReasonId}`
              : titleId
          }
          disabled={disabled}
          onClick={() => void close()}
        />
      ) : null}
    </section>
  );
}
