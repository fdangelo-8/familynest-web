"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button/Button";
import { Panel } from "@/components/ui/Panel/Panel";
import { notifyEventsChanged } from "@/lib/events-changed";
import { it } from "@/lib/i18n/messages/it";
import { EventDetailBody } from "./EventDetailBody";
import { addressedEvent, type EventPanelTarget } from "./useEventPanelAddress";

const m = it.impegno;

/** An event of the page that the panel can show, in the order of the page. */
export type EventPanelEntry = { id: string; day: string; title: string };

export type EventDetailPanelProps = {
  target: EventPanelTarget;
  /** ↑ ↓ pass to the one before or after */
  entries: ReadonlyArray<EventPanelEntry>;
  /** ↑ ↓: the address is replaced */
  onStep: (id: string, day: string) => void;
  onClose: () => void;
  /** Where the focus goes when the panel closes: the row of the event shown */
  returnFocus: () => HTMLElement | null;
};

function isTyping(element: Element): boolean {
  return (
    element instanceof HTMLElement &&
    (element.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName))
  );
}

/**
 * The detail of an event in the panel on the right (#1024; A4c #671 uses it
 * too): `Panel` with its own address, `EventDetailBody` and the foot «Elimina»,
 * «Modifica», «Fatto». It stays on screen while passing from one event to
 * another, so the focus does not leave it.
 */
export function EventDetailPanel({
  target,
  entries,
  onStep,
  onClose,
  returnFocus,
}: EventDetailPanelProps) {
  const key = `${target.id}|${target.day ?? ""}`;
  // A save can give the event a new id or day: it is still the same reading,
  // not another event, and it does not go back to the skeleton.
  const [saved, setSaved] = useState<Readonly<Record<string, string>>>({});
  const instance = saved[key] ?? key;
  const deleted = useRef(false);

  const handleSaved = useCallback(
    (id: string, day: string) => {
      setSaved((all) => ({ ...all, [`${id}|${day}`]: instance }));
      // The address follows, with no new step.
      onStep(id, day);
    },
    [instance, onStep],
  );

  const handleDeleted = useCallback(() => {
    deleted.current = true;
    onClose();
  }, [onClose]);

  const index = entries.findIndex(
    (entry) => entry.id === target.id && entry.day === target.day,
  );
  const listedTitle = entries[index]?.title;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return;
      }
      const from = event.target;
      if (!(from instanceof Element) || isTyping(from)) return;
      const panel = from.closest(".pannello");
      if (!panel) return;
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) {
        return;
      }
      // The arrows choose the event: the panel does not scroll with them.
      event.preventDefault();
      const shown = addressedEvent();
      const at = entries.findIndex(
        (entry) => entry.id === shown.id && entry.day === shown.day,
      );
      if (at < 0) return;
      const next = entries[at + (event.key === "ArrowDown" ? 1 : -1)];
      if (!next) return;
      // What has the focus in the body is about to leave.
      if (from.closest(".pannello__corpo")) {
        panel.querySelector<HTMLElement>(".pannello__testata button")?.focus();
      }
      onStep(next.id, next.day);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [entries, onStep]);

  return (
    <EventDetailBody
      variant="panel"
      eventId={target.id}
      day={target.day}
      instance={instance}
      onSaved={handleSaved}
      onDeleted={handleDeleted}
      onChanged={notifyEventsChanged}
    >
      {({ title, body, edit, remove }) => (
        <Panel
          open
          address
          onClose={onClose}
          title={title ?? listedTitle ?? m.panelTitle}
          returnFocus={() =>
            deleted.current
              ? document.getElementById("contenuto")
              : returnFocus()
          }
          footerStart={
            remove ? (
              <Button
                variant="link"
                inactive={!remove.ready}
                aria-haspopup="dialog"
                onClick={remove.open}
              >
                {m.panelRemove}
              </Button>
            ) : null
          }
          footerEnd={
            <>
              {edit ? (
                <Button
                  variant="secondary"
                  small
                  inactive={!edit.ready}
                  aria-haspopup="dialog"
                  onClick={edit.open}
                >
                  {it.edit}
                </Button>
              ) : null}
              <Button small onClick={onClose}>
                {m.panelDone}
              </Button>
            </>
          }
          data-testid="impegno-pannello"
        >
          {body}
        </Panel>
      )}
    </EventDetailBody>
  );
}
