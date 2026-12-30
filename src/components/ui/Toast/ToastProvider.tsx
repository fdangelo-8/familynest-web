"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { it } from "@/lib/i18n/messages/it";
import { getLongToasts } from "@/lib/toast-length";
import { cx } from "../cx";
import { Icon, type IconName } from "../Icon/Icon";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

/** The toast disappears by itself after 5 seconds. */
const TOAST_DURATION_MS = 5000;

/** With «Messaggi in basso più lunghi» on, every toast stays this long (#1209). */
const LONG_TOAST_DURATION_MS = 60_000;

/** When the countdown starts again, the toast stays at least this long (#1202). */
const MIN_RESUME_MS = 3000;

/** Why the countdown is stopped: it runs only when none of these holds. */
type Hold = "mouse" | "focus" | "hidden";

export type ToastOptions = {
  text: string;
  /** Optional bold part shown before the text, for example "3 cose" */
  lead?: string;
  /** Icon before the text: absent or `null` = no icon (Components 2.0) */
  icon?: IconName | null;
  /** Optional bold part shown after the text, for example the name of the item */
  emphasis?: string;
  /** Normal text right after `emphasis`, for example "." (no space added) */
  after?: string;
  /**
   * Called once when the toast leaves the screen, whatever the reason: time
   * over, "Annulla", the action, replaced by another toast, or `hideToast()`.
   */
  onClose?: () => void;
  /** Milliseconds before it goes away by itself (default 5000) */
  duration?: number;
  /** For screens without the bottom navigation: sits lower */
  withoutNav?: boolean;
} & (
  | {
      /** With a function the toast shows an "Annulla" button that calls it */
      onUndo?: () => void;
      action?: never;
    }
  | {
      /**
       * One action with the text and the function chosen by the page (A4c,
       * #796), for example "Apri WhatsApp". Same look as "Annulla"; once
       * touched the toast closes. A toast has at most one action.
       */
      action: { label: string; onClick: () => void };
      onUndo?: never;
    }
);

type ToastState = ToastOptions & {
  id: number;
  /** Ends with «Ci arrivi con Alt+Z.», decided once when the toast is shown */
  keyHint: boolean;
};

type ToastApi = {
  /** Shows a toast. A new toast replaces the visible one (decision D-6). */
  showToast: (options: ToastOptions) => void;
  /** Hides the visible toast, if any */
  hideToast: () => void;
  /** Hides the visible toast only if it has no button (#1267) */
  hideToastWithoutAction: () => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>");
  return api;
}

const noToast = () => {};

/**
 * For the shared layers (`Sheet`): closes the toast that would cover them, the
 * one without a button; «Annulla» and the actions stay (#1267). It does
 * nothing where there is no provider, as there is no toast there.
 */
export function useHideToastWithoutAction(): () => void {
  return useContext(ToastContext)?.hideToastWithoutAction ?? noToast;
}

const CONTROLS =
  "a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])";

/** Focuses the element and says whether it took the focus. */
function takesFocus(element: HTMLElement, options?: FocusOptions) {
  element.focus(options);
  return document.activeElement === element;
}

/**
 * Gives the focus back after the toast: to the element it came from, if it is
 * still in the page and can take it, else to `main#contenuto`. A page without
 * it (access, gallery) gets its focusable `main`, else the first control:
 * never the `body`. No `id` is added there: `#contenuto` is also a CSS
 * container.
 */
function restoreFocus(origin: HTMLElement | null) {
  if (origin?.isConnected && origin !== document.body) {
    if (takesFocus(origin)) return;
  }
  const main =
    document.getElementById("contenuto") ??
    document.querySelector<HTMLElement>('main[tabindex="-1"]');
  if (main && takesFocus(main, { preventScroll: true })) return;
  const controls = [
    ...document.querySelectorAll<HTMLElement>(`main :is(${CONTROLS})`),
    ...document.querySelectorAll<HTMLElement>(CONTROLS),
  ];
  for (const control of controls) {
    if (control.closest(".zona-toast")) continue;
    if (takesFocus(control, { preventScroll: true })) return;
  }
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const counter = useRef(0);
  // The toast on screen, to know which `onClose` to call when it leaves.
  const visible = useRef<ToastState | null>(null);
  // The live region, in the page before any text (#1202).
  const region = useRef<HTMLDivElement>(null);
  // Where the focus was before it entered the toast.
  const origin = useRef<HTMLElement | null>(null);
  // A key was pressed: also on the pages without `ShortcutsProvider`, which
  // writes `html[data-tastiera]`.
  const keyPressed = useRef(false);

  // Alt+Z goes to the action of the toast and back; Esc goes back. Here and
  // not in `ShortcutsProvider`, which works only with the computer shape.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      keyPressed.current = true;
      const inside = region.current?.contains(document.activeElement) ?? false;
      const altZ =
        event.code === "KeyZ" &&
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey;
      if (!altZ && !(event.key === "Escape" && inside)) return;
      // Under a sheet or a dialog the key stays to the browser.
      if (event.repeat || document.querySelector('[aria-modal="true"]')) return;
      if (inside) {
        event.preventDefault();
        event.stopPropagation();
        restoreFocus(origin.current);
        return;
      }
      const button =
        region.current?.querySelector<HTMLButtonElement>(".toast__azione");
      if (!button) return;
      event.preventDefault();
      button.focus();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  const showToast = useCallback((options: ToastOptions) => {
    counter.current += 1;
    const previous = visible.current;
    const next = {
      ...options,
      id: counter.current,
      // Decided once: a choice changed later counts from the next toast.
      duration: getLongToasts() ? LONG_TOAST_DURATION_MS : options.duration,
      keyHint:
        Boolean(options.action || options.onUndo) &&
        (keyPressed.current ||
          document.documentElement.dataset.tastiera === "si"),
    };
    visible.current = next;
    setToast(next);
    previous?.onClose?.();
  }, []);
  /** Closes the toast with this id, or the visible one when no id is given. */
  const closeToast = useCallback((id?: number) => {
    const current = visible.current;
    if (!current || (id !== undefined && current.id !== id)) return;
    visible.current = null;
    setToast(null);
    current.onClose?.();
  }, []);
  const hideToast = useCallback(() => closeToast(), [closeToast]);
  const hideToastWithoutAction = useCallback(() => {
    const current = visible.current;
    if (current && !current.action && !current.onUndo) closeToast(current.id);
  }, [closeToast]);

  const api = useMemo(
    () => ({ showToast, hideToast, hideToastWithoutAction }),
    [showToast, hideToast, hideToastWithoutAction],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Always here, also from the server: a screen reader reads a new text
          only inside a region it already knows. No class of style. */}
      <div
        ref={region}
        className="zona-toast"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {toast ? (
          <ToastView
            key={toast.id}
            toast={toast}
            originRef={origin}
            onHide={closeToast}
          />
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({
  toast,
  originRef,
  onHide,
}: {
  toast: ToastState;
  originRef: RefObject<HTMLElement | null>;
  onHide: (id: number) => void;
}) {
  const remaining = useRef(toast.duration ?? TOAST_DURATION_MS);
  const startedAt = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const holds = useRef(new Set<Hold>());
  const textId = useId();

  const id = toast.id;
  const start = useCallback(() => {
    window.clearTimeout(timer.current);
    startedAt.current = Date.now();
    timer.current = window.setTimeout(() => onHide(id), remaining.current);
  }, [onHide, id]);

  // The countdown stops while the toast has the mouse or the focus on it, or
  // the tab is hidden.
  const hold = useCallback((reason: Hold) => {
    holds.current.add(reason);
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    remaining.current = Math.max(
      0,
      remaining.current - (Date.now() - startedAt.current),
    );
  }, []);

  const release = useCallback(
    (reason: Hold) => {
      if (!holds.current.delete(reason) || holds.current.size > 0) return;
      remaining.current = Math.max(MIN_RESUME_MS, remaining.current);
      start();
    },
    [start],
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hold("hidden");
      else release("hidden");
    };
    if (document.visibilityState === "hidden") hold("hidden");
    else if (holds.current.size === 0) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearTimeout(timer.current);
    };
  }, [start, hold, release]);

  // A toast that leaves with the keyboard focus on it (replaced by another,
  // hidden by the page) gives it back before its button is gone. Not after a
  // tap or a click: that would reopen the keyboard of a phone.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current;
    return () => {
      const active = document.activeElement;
      if (node?.contains(active) && active?.matches(":focus-visible")) {
        restoreFocus(originRef.current);
      }
    };
  }, [originRef]);

  const actionLabel = toast.action
    ? toast.action.label
    : toast.onUndo
      ? it.cancel
      : null;

  const onAction = (event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget;
    if (toast.action) toast.action.onClick();
    else toast.onUndo?.();
    // `detail` 0: pressed from the keyboard. A page that moves the focus
    // itself, now or later, wins.
    if (event.detail === 0 && document.activeElement === button) {
      restoreFocus(originRef.current);
    }
    onHide(id);
  };

  return (
    <div
      ref={box}
      className={cx("toast", toast.withoutNav && "toast--senza-nav")}
      onMouseEnter={() => hold("mouse")}
      onMouseLeave={() => release("mouse")}
      onFocus={(event) => {
        const from = event.relatedTarget;
        if (!event.currentTarget.contains(from)) {
          originRef.current = from instanceof HTMLElement ? from : null;
        }
        hold("focus");
      }}
      onBlur={() => release("focus")}
      data-testid="toast"
    >
      {toast.icon ? <Icon name={toast.icon} /> : null}
      <span className="toast__testo" id={textId}>
        {toast.lead ? (
          <>
            <b>{toast.lead}</b>{" "}
          </>
        ) : null}
        {toast.text}
        {toast.emphasis ? (
          <>
            {" "}
            <b>{toast.emphasis}</b>
            {toast.after}
          </>
        ) : null}
      </span>
      {actionLabel !== null ? (
        <button
          type="button"
          className="toast__azione"
          aria-keyshortcuts="Alt+Z"
          aria-describedby={textId}
          onClick={onAction}
        >
          {actionLabel}
        </button>
      ) : null}
      {toast.keyHint ? (
        <VisuallyHidden>{it.toast.keyHint}</VisuallyHidden>
      ) : null}
    </div>
  );
}
