"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { haptic } from "@/lib/haptic";
import { it } from "@/lib/i18n/messages/it";
import { cx } from "../cx";
import { Alert } from "../Alert/Alert";
import { Button } from "../Button/Button";
import { useAnimatedClose, useDialogFocus, useIsDesktop } from "../overlay";
import { Sheet } from "../Sheet/Sheet";

export type ConfirmAction = {
  label: string;
  /**
   * Sync: the dialog closes right after. Async: the button shows the spinner,
   * the other buttons are inactive and Esc and the veil do nothing until the
   * promise settles. It closes when the promise resolves, except with `false`;
   * with `false` or a rejection the dialog stays open and shows `errorText`.
   */
  onClick: () => void | boolean | Promise<void | boolean>;
  variant?: "primary" | "secondary" | "pericolo-pieno";
};

export type ConfirmDialogProps = {
  open: boolean;
  /** Called when the dialog closes: after an action, "Annulla", Esc or a tap on the veil */
  onClose: () => void;
  /** A question: becomes the accessible name */
  title: string;
  /** The consequence: becomes the accessible description */
  text: string;
  /**
   * One or more actions, in the order given. "Annulla" is always added: with
   * one action on its left, in the same row; with more, below them.
   */
  actions: ReadonlyArray<ConfirmAction>;
  /** Shown between the text and the buttons when an async action fails */
  errorText?: string;
  /** The dialog opens over a sheet or modal: the veil gets `.velo--sopra-foglio` */
  aboveSheet?: boolean;
  /**
   * With the phone shape the confirmation is a bottom sheet (`cb1-03`, #830):
   * the question in the head with the X, the text and the buttons in the body,
   * «Annulla» written and underlined in the foot. The computer shape keeps the
   * centered dialog. Without it the dialog is the same on every shape.
   */
  phoneSheet?: boolean;
  className?: string;
  "data-testid"?: string;
};

export function ConfirmDialog(props: ConfirmDialogProps) {
  const windowShape = useIsDesktop();
  if (!props.open || typeof document === "undefined") return null;
  if (props.phoneSheet && !windowShape) return <ConfirmSheet {...props} />;
  return createPortal(<ConfirmContent {...props} />, document.body);
}

/**
 * Runs the actions of a confirmation: the busy label, the failure, the
 * closing. Shared by the dialog and the phone sheet.
 */
function useConfirmRun(closing: boolean, requestClose: () => void) {
  // Label of the running async action, null when idle
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const run = (action: ConfirmAction) => {
    if (closing || busy !== null) return;
    setFailed(false);
    let result: ReturnType<ConfirmAction["onClick"]>;
    try {
      result = action.onClick();
    } catch {
      setFailed(true);
      return;
    }
    if (result instanceof Promise) {
      setBusy(action.label);
      result.then(
        (value) => {
          setBusy(null);
          if (value === false) setFailed(true);
          else requestClose();
        },
        () => {
          setBusy(null);
          setFailed(true);
        },
      );
    } else if (result === false) {
      setFailed(true);
    } else {
      requestClose();
    }
  };

  return { busy, failed, run };
}

function ConfirmSheet({
  onClose,
  title,
  text,
  actions,
  errorText = it.sheetsDates.actionFailed,
  "data-testid": testId,
}: ConfirmDialogProps) {
  const textId = useId();
  const alertRef = useRef<HTMLDivElement>(null);
  const [closeRequested, setCloseRequested] = useState(false);
  const requestClose = useCallback(() => setCloseRequested(true), []);
  const { busy, failed, run } = useConfirmRun(closeRequested, requestClose);

  useEffect(() => {
    haptic("avviso");
  }, []);

  useEffect(() => {
    if (failed) alertRef.current?.focus();
  }, [failed]);

  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      closeRequested={closeRequested}
      locked={busy !== null}
      role="alertdialog"
      aria-describedby={textId}
      footer={
        <div className="foglio__piede-riga foglio__piede-riga--centro">
          <Button
            variant="link"
            initialFocus
            inactive={busy !== null}
            onClick={requestClose}
          >
            {it.cancel}
          </Button>
        </div>
      }
      data-testid={testId}
    >
      <div className="dialogo__foglio">
        <p className="dialogo__testo" id={textId}>
          {text}
        </p>
        {failed ? (
          <Alert
            variant="errore"
            alertRef={alertRef}
            tabIndex={-1}
            data-testid="dialogo-errore"
          >
            {errorText}
          </Alert>
        ) : null}
        <div
          className="dialogo__azioni dialogo__azioni--foglio"
          data-in-corso={busy !== null ? "" : undefined}
        >
          {actions.map((action) => (
            <Button
              key={action.label}
              variant={action.variant ?? "secondary"}
              full
              loading={busy === action.label}
              onClick={() => run(action)}
              inactive={busy !== null && busy !== action.label}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

function ConfirmContent({
  onClose,
  title,
  text,
  actions,
  errorText = it.sheetsDates.actionFailed,
  aboveSheet = false,
  className,
  "data-testid": testId,
}: ConfirmDialogProps) {
  const titleId = useId();
  const textId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const { closing, requestClose } = useAnimatedClose(onClose);
  const { busy, failed, run } = useConfirmRun(closing, requestClose);

  // While an action runs nothing can close the dialog.
  const closeIfIdle = () => {
    if (busy === null) requestClose();
  };

  useDialogFocus(dialogRef, { onEscape: closeIfIdle, initialFocus: "marked" });

  // The dialog asks for attention once, when it opens (F4c): on the web
  // `haptic` does nothing, the native shell will buzz the phone.
  useEffect(() => {
    haptic("avviso");
  }, []);

  // After a failure the focus goes to the notice, which is announced.
  useEffect(() => {
    if (failed) alertRef.current?.focus();
  }, [failed]);

  const single = actions.length === 1;
  const cancel = (
    <Button
      variant="link"
      initialFocus
      inactive={busy !== null}
      onClick={closeIfIdle}
    >
      {it.cancel}
    </Button>
  );

  return (
    <>
      <div
        className={cx(
          "velo",
          aboveSheet && "velo--sopra-foglio",
          closing && "is-uscita",
        )}
        onClick={closeIfIdle}
        aria-hidden="true"
        data-testid="velo"
      />
      <div
        ref={dialogRef}
        className={cx("dialogo", closing && "is-uscita", className)}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        data-testid={testId}
      >
        <h2 className="dialogo__titolo" id={titleId}>
          {title}
        </h2>
        <p className="dialogo__testo" id={textId}>
          {text}
        </p>
        {failed ? (
          <Alert
            variant="errore"
            alertRef={alertRef}
            tabIndex={-1}
            data-testid="dialogo-errore"
          >
            {errorText}
          </Alert>
        ) : null}
        <div
          className={cx("dialogo__azioni", single && "dialogo__azioni--riga")}
          data-in-corso={busy !== null ? "" : undefined}
        >
          {/* One action: «Annulla» on the left and first in the DOM. With more
              actions it is centered below them (#1076). */}
          {single ? cancel : null}
          {actions.map((action) => (
            <Button
              key={action.label}
              variant={action.variant ?? "secondary"}
              full={!single}
              loading={busy === action.label}
              onClick={() => run(action)}
              inactive={busy !== null && busy !== action.label}
            >
              {action.label}
            </Button>
          ))}
          {single ? null : (
            <div className="foglio__piede-riga foglio__piede-riga--centro">
              {cancel}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
