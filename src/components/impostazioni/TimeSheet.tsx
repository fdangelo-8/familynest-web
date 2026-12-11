"use client";

import { useEffect, useRef, useState } from "react";
import { TimeField } from "@/components/ui/Field/Field";
import { Alert } from "@/components/ui/Alert/Alert";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { it } from "./messages/it";
import type { Failure, SaveResult } from "./model";

/**
 * The small sheet of a time (§7): the time field of F4c, the value of now and
 * «Fatto» in the head. A time outside the limit, or not on a quarter of an
 * hour, shows the error under the field and sends nothing. The sheet stays
 * open when the saving fails.
 */
export function TimeSheet({
  title,
  value,
  allowed,
  rangeError,
  onSave,
  onClose,
}: {
  title: string;
  /** `HH:MM` */
  value: string;
  allowed: (time: string) => boolean;
  rangeError: string;
  onSave: (time: string) => Promise<SaveResult>;
  onClose: () => void;
}) {
  const [time, setTime] = useState(value);
  const typed = useRef(value);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const saving = useRef(false);
  const fieldRef = useRef<HTMLDivElement>(null);

  // A wrong time: the focus goes back to the field, where the error is.
  useEffect(() => {
    if (error) fieldRef.current?.querySelector("input")?.focus();
  }, [error]);

  async function done() {
    if (saving.current) return;
    const next = typed.current;
    if (!allowed(next)) {
      setError(rangeError);
      return;
    }
    setError(null);
    setFailure(null);
    saving.current = true;
    setBusy(true);
    let result: SaveResult;
    try {
      result = await onSave(next);
    } catch {
      result = { ok: false, reason: "network" };
    }
    saving.current = false;
    setBusy(false);
    if (result.ok) setClosing(true);
    else setFailure(result.reason);
  }

  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      closeRequested={closing}
      action={{ label: it.done, onClick: () => void done(), busy }}
    >
      <div className="impostazioni-foglio">
        {failure ? (
          <Alert
            variant="errore"
            icon={failure === "network" ? "wifi-off" : "circle-alert"}
          >
            {failure === "network" ? it.saveFailedNetwork : it.saveFailedServer}
          </Alert>
        ) : null}
        <div ref={fieldRef}>
          <TimeField
            label={it.timeField}
            value={time}
            error={error ?? undefined}
            onChange={(event) => {
              typed.current = event.target.value;
              setTime(event.target.value);
              setError(null);
            }}
          />
        </div>
      </div>
    </Sheet>
  );
}
