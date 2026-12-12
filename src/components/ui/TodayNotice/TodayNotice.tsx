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

type Phase = "shown" | "leaving" | "back" | "gone";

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
   * Shows the X when given. Called as soon as the notice starts to leave;
   * `false` (or a rejection) means the closing was not saved: the notice
   * comes back where it was and the page shows its own error.
   */
  onClose?: () => boolean | void | Promise<boolean | void>;
  /**
   * Called once the notice has left for good (after the exit): the page
   * moves the focus here (the `h1`). The page removes the notice from its
   * data in this callback, not in `onClose`, or the exit would be cut.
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

  // When the notice is gone, whatever sat under it rises to its place with
  // `transform` only (never animating the height).
  useLayoutEffect(() => {
    if (phase !== "gone") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = getComputedStyle(document.documentElement);
    const duration = toMilliseconds(root.getPropertyValue("--durata-rapida"));
    const easing = root.getPropertyValue("--curva").trim() || "ease";
    if (!reduce.matches && duration > 0) {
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
  }, [phase]);

  async function close() {
    const element = ref.current;
    if (!onClose || disabled || busy.current || !element) return;
    busy.current = true;
    setPhase("leaving");
    const exit = wait(
      toMilliseconds(getComputedStyle(element).transitionDuration),
    );
    let saved = false;
    try {
      saved = (await onClose()) !== false;
    } catch {
      saved = false;
    }
    await exit;
    busy.current = false;
    if (saved) {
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
      setPhase("gone");
    } else {
      setPhase("back");
    }
  }

  if (phase === "gone") return null;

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
