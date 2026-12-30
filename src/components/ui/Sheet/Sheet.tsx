"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { PHONE_QUERY } from "@/lib/breakpoints";
import { it } from "@/lib/i18n/messages/it";
import { cx } from "../cx";
import { Button } from "../Button/Button";
import type { IconName } from "../Icon/Icon";
import { IconButton } from "../IconButton/IconButton";
import { Spinner } from "../Spinner/Spinner";
import {
  hasOpenOverlay,
  useAnimatedClose,
  useDialogFocus,
  useIsDesktop,
  useScrollNeedsFocus,
} from "../overlay";
import { useHideToastWithoutAction } from "../Toast/ToastProvider";

/** The written action on the right of the head («Salva»). */
export type SheetAction = {
  label: string;
  onClick: () => void;
  /** Saving: the spinner takes the place of the label and the sheet cannot close */
  busy?: boolean;
  disabled?: boolean;
  /**
   * Muted look (`.btn-link--secondario`) but still touchable: no `disabled`
   * and no `aria-disabled`. For an action whose tap leads to the first error.
   */
  muted?: boolean;
};

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  /**
   * Goes back instead of closing: the back arrow («Indietro», in place of the
   * X), Esc, the veil and the drag call it and the
   * sheet stays open, with no exit animation (the parent changes the content).
   * Without it they close the sheet, as usual. Ignored while `locked`.
   */
  onBack?: () => void;
  /** Required: becomes the `h2` and the accessible name of the dialog */
  title: string;
  /**
   * Optional accessible name of the dialog, used instead of `title` (`aria-label`).
   * The visible title does not change. It should start with the visible title.
   */
  ariaLabel?: string;
  /** Body content, same on mobile and desktop */
  children: ReactNode;
  /**
   * Fixed foot with a line above (`.foglio__piede`), for «Annulla» and the
   * main action: use `SheetFooter`. Never together with `action`.
   */
  footer?: ReactNode;
  /** Window: the foot holds only the main button, kept on the right (`.modale__piede--fine`) */
  footerEnd?: boolean;
  /** Written action on the right of the head (`.foglio__azione`), instead of a foot */
  action?: SheetAction;
  /** `start`: the title sits on the left after the X and wraps (long sentences) */
  titleAlign?: "center" | "start";
  /**
   * `pagina` (A12 #545, cb1-40): a sheet that looks like a page. With the phone
   * shape the head keeps only the X and the `h2` is the first thing of the
   * body, on the left, with the size of a page title (`.foglio--titolo-grande`);
   * the focus starts on it. The window of a computer is the usual one.
   */
  titleSize?: "pagina";
  /** Short line on the right of the head (`.foglio__info`), e.g. a hint and a `kbd` */
  info?: ReactNode;
  /** Optional side column (`.modale__lato`) in the window. Without it the modal is single (`.modale--singola`). */
  side?: ReactNode;
  /** Phone only: the sheet reaches up to the safe area (`.foglio--alto`) */
  tall?: boolean;
  /**
   * `finestra`: with the computer shape the sheet is the window of «Chi vuoi
   * invitare?» (`.modale--finestra`): 560 px wide, the title on the left and
   * the X on the right, `--shadow-finestra`. With the phone shape nothing
   * changes: bottom sheet, X on the left, title in the middle. Not with `side`.
   * `finestra-media`: the same window, 480 px wide (`--size-finestra-media`).
   */
  layout?: "finestra" | "finestra-media";
  /**
   * The sheet comes up by itself, without a tap (the news at the first
   * opening, B5 #564): a calmer entrance, `--durata-apertura` with
   * `--curva-entrata` (`.foglio--lento`, `.modale--lento`, `.velo--lento`).
   * The exit is the usual one; with reduced motion nothing changes.
   */
  slowEntrance?: boolean;
  /** While true X, Esc, the veil and the drag do not close the sheet (saving in progress) */
  locked?: boolean;
  /** Turns true when the parent wants the sheet to leave with its exit animation; `onClose` runs after it */
  closeRequested?: boolean;
  /** `id` of the text that describes the dialog (`aria-describedby`) */
  "aria-describedby"?: string;
  /** `alertdialog` for a confirmation that asks for an answer (`ConfirmDialog` on the phone). Default `dialog`. */
  role?: "dialog" | "alertdialog";
  className?: string;
  "data-testid"?: string;
};

/** Share of the sheet height beyond which a drag closes it (decision D-5). */
const DRAG_CLOSE_RATIO = 0.25;

/**
 * Same content in two shapes: bottom sheet (`.foglio`) and, from 1024 px
 * wide (the same threshold as the pages), centered modal (`.modale`).
 */
export function Sheet(props: SheetProps) {
  if (!props.open || typeof document === "undefined") return null;
  return createPortal(<SheetContent {...props} />, document.body);
}

function SheetContent({
  onClose,
  onBack,
  title,
  ariaLabel,
  children,
  footer,
  footerEnd,
  action,
  titleAlign = "center",
  titleSize,
  info,
  side,
  tall,
  layout,
  slowEntrance = false,
  locked: lockedProp = false,
  closeRequested = false,
  "aria-describedby": describedBy,
  role = "dialog",
  className,
  "data-testid": testId,
}: SheetProps) {
  const windowShape = useIsDesktop();
  // On the phone a toast already on screen would cover the foot of the sheet
  // (#1267). Once, on opening: a toast born later stays. A layout effect, so
  // that it runs before the toasts shown by the effects of the same commit.
  const hideToastWithoutAction = useHideToastWithoutAction();
  useLayoutEffect(() => {
    if (window.matchMedia(PHONE_QUERY).matches) hideToastWithoutAction();
  }, [hideToastWithoutAction]);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const [aboveSheet] = useState(hasOpenOverlay);
  const { closing, requestClose: startClose } = useAnimatedClose(onClose);
  const locked = lockedProp || action?.busy === true;
  const lockedRef = useRef(locked);
  useEffect(() => {
    lockedRef.current = locked;
  });
  const onBackRef = useRef(onBack);
  useEffect(() => {
    onBackRef.current = onBack;
  });
  const requestClose = useCallback(() => {
    if (lockedRef.current) return;
    if (onBackRef.current) onBackRef.current();
    else startClose();
  }, [startClose]);
  useEffect(() => {
    if (closeRequested) startClose();
  }, [closeRequested, startClose]);

  useDialogFocus(dialogRef, { onEscape: requestClose, initialFocus: "field" });
  const contentRef = useRef<HTMLDivElement>(null);
  // A tall body of text only: it takes the focus, so the keyboard scrolls it.
  const contentFocus = useScrollNeedsFocus(contentRef);

  const onHeadDown = (event: PointerEvent<HTMLDivElement>) => {
    if (lockedRef.current) return;
    // The X and the action keep their own tap: the drag starts elsewhere.
    if ((event.target as HTMLElement).closest("button")) return;
    dragStart.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.classList.remove("is-rientro");
      dialog.classList.add("is-trascinato");
    }
  };

  const onHeadMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null) return;
    const delta = Math.max(0, event.clientY - dragStart.current);
    dialogRef.current?.style.setProperty("--trascinamento", `${delta}px`);
  };

  const onHeadUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStart.current === null) return;
    const delta = Math.max(0, event.clientY - dragStart.current);
    dragStart.current = null;
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.classList.remove("is-trascinato");
    const beyond =
      delta > dialog.offsetHeight * DRAG_CLOSE_RATIO && !lockedRef.current;
    if (beyond && !onBackRef.current) {
      requestClose();
      return;
    }
    // Going back: the sheet slides to its place first, then the parent acts.
    dialog.classList.add("is-rientro");
    dialog.style.removeProperty("--trascinamento");
    if (beyond) requestClose();
  };

  const dragProps = windowShape
    ? {}
    : {
        onPointerDown: onHeadDown,
        onPointerMove: onHeadMove,
        onPointerUp: onHeadUp,
        onPointerCancel: onHeadUp,
      };

  const bigTitle = titleSize === "pagina" && !windowShape;
  const heading = (
    <h2
      className="foglio__titolo"
      id={titleId}
      tabIndex={titleSize ? -1 : undefined}
      data-autofocus={titleSize ? "" : undefined}
    >
      {title}
    </h2>
  );

  return (
    <>
      <div
        className={cx(
          "velo",
          aboveSheet && "velo--sopra-foglio",
          slowEntrance && "velo--lento",
          closing && "is-uscita",
        )}
        onClick={requestClose}
        aria-hidden="true"
        data-testid="velo"
      />
      {/* One tree for both shapes: crossing the threshold only changes
          classes, so the content (and what the user typed) is never remounted. */}
      <div
        ref={dialogRef}
        className={cx(
          windowShape ? "modale" : "foglio",
          windowShape && !side && !layout && "modale--singola",
          windowShape && !side && layout && "modale--finestra",
          windowShape &&
            !side &&
            layout === "finestra-media" &&
            "modale--finestra-media",
          windowShape && slowEntrance && "modale--lento",
          !windowShape && slowEntrance && "foglio--lento",
          !windowShape && tall && "foglio--alto",
          !windowShape && Boolean(footer) && "foglio--con-piede",
          titleAlign === "start" && "foglio--titolo-inizio",
          bigTitle && "foglio--titolo-grande",
          closing && "is-uscita",
          className,
        )}
        role={role}
        aria-modal="true"
        aria-labelledby={ariaLabel ? undefined : titleId}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        data-testid={testId}
      >
        <div className={windowShape ? "modale__corpo" : "foglio__corpo"}>
          <div
            className="foglio__testa"
            data-testid="sheet-testa"
            {...dragProps}
          >
            <IconButton
              icon={onBack ? "arrow-left" : "x"}
              aria-label={onBack ? it.back : it.close}
              aria-disabled={locked}
              onClick={requestClose}
              className="foglio__chiudi"
              data-testid="sheet-chiudi"
            />
            {action ? <SheetActionButton action={action} /> : null}
            {bigTitle ? null : heading}
            {info && !action ? (
              <span className="foglio__info">{info}</span>
            ) : null}
          </div>
          <div
            ref={contentRef}
            className="foglio__contenuto"
            tabIndex={contentFocus ? 0 : undefined}
            role={contentFocus ? "group" : undefined}
            aria-labelledby={contentFocus ? titleId : undefined}
          >
            {bigTitle ? heading : null}
            {children}
          </div>
          {footer ? (
            <div
              className={
                windowShape
                  ? cx("modale__piede", footerEnd && "modale__piede--fine")
                  : "foglio__piede"
              }
            >
              {footer}
            </div>
          ) : null}
        </div>
        {windowShape && side ? (
          <aside className="modale__lato">{side}</aside>
        ) : null}
      </div>
    </>
  );
}

function SheetActionButton({ action }: { action: SheetAction }) {
  const { label, onClick, busy = false, disabled = false, muted } = action;
  const inactive = busy || disabled;
  return (
    <button
      type="button"
      className={cx(
        "btn-link",
        "foglio__azione",
        busy && "is-caricamento",
        muted && !inactive && "btn-link--secondario",
      )}
      aria-label={busy ? label : undefined}
      aria-busy={busy || undefined}
      aria-disabled={inactive || undefined}
      onClick={inactive ? undefined : onClick}
      data-testid="sheet-azione"
    >
      {busy ? (
        <>
          <span className="foglio__azione-testo" aria-hidden="true">
            {label}
          </span>
          <Spinner />
        </>
      ) : (
        label
      )}
    </button>
  );
}

/**
 * Foot of the window with two groups (`.foglio__piede--due-gruppi`, #618):
 * `start` on the left («Copia il link»), `children` on the right («Annulla»
 * and the main action, `--space-3` apart). When they do not fit, the right
 * group goes under the left one. Pass it as `footer`.
 */
export function SheetFooterGroups({
  start,
  children,
}: {
  start: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="foglio__piede-riga foglio__piede--due-gruppi">
      <div className="foglio__piede-gruppo">{start}</div>
      <div className="foglio__piede-gruppo foglio__piede-gruppo--fine">
        {children}
      </div>
    </div>
  );
}

/**
 * Content of the fixed foot of a sheet: «Annulla», written and underlined, on
 * the left and the main action, full, on the right. Pass it as `footer`.
 */
export function SheetFooter({
  onCancel,
  cancelLabel = it.cancel,
  cancelLoading,
  cancelInactive,
  action,
}: {
  onCancel: () => void;
  cancelLabel?: string;
  /** The link on the left is an action that writes («Copia il link») */
  cancelLoading?: boolean;
  cancelInactive?: boolean;
  action: {
    label: string;
    onClick?: () => void;
    /** `submit` with `form` sends a form that sits in the body of the sheet */
    type?: "button" | "submit";
    form?: string;
    loading?: boolean;
    inactive?: boolean;
    /** Not ready yet (a required field is empty): `disabled` in the page */
    disabled?: boolean;
    /** Sign before the label («Condividi», A21 #554) */
    icon?: IconName;
  };
}) {
  return (
    <div className="foglio__piede-riga">
      <Button
        variant="link"
        loading={cancelLoading}
        inactive={cancelInactive}
        onClick={onCancel}
        data-testid="sheet-annulla"
      >
        {cancelLabel}
      </Button>
      <Button
        type={action.type}
        form={action.form}
        loading={action.loading}
        inactive={action.inactive}
        disabled={action.disabled}
        onClick={action.onClick}
        icon={action.icon}
        data-testid="sheet-azione-piede"
      >
        {action.label}
      </Button>
    </div>
  );
}
