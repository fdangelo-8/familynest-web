"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { WeekdayPicker } from "@/components/ui/WeekdayPicker/WeekdayPicker";
import { it } from "./messages/it";
import type { Failure, SaveResult } from "./model";

/**
 * The sheet «In quali giorni» (§6): seven chips and «Fatto» in the head. No
 * day chosen shows «Scegli almeno un giorno.» and nothing is sent. The sheet
 * stays open when the saving fails.
 */
export function DaysSheet({
  value,
  onSave,
  onClose,
}: {
  value: readonly number[];
  onSave: (days: number[]) => Promise<SaveResult>;
  onClose: () => void;
}) {
  const [days, setDays] = useState<number[]>([...value]);
  const [error, setError] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const saving = useRef(false);
  const firstChip = useRef<HTMLButtonElement>(null);

  // No day: the focus goes to the first chip, where the error is.
  useEffect(() => {
    if (error) firstChip.current?.focus();
  }, [error]);

  async function done() {
    if (saving.current) return;
    if (days.length === 0) {
      setError(true);
      return;
    }
    setError(false);
    setFailure(null);
    saving.current = true;
    setBusy(true);
    let result: SaveResult;
    try {
      result = await onSave(days);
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
      title={it.onWhichDays}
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
        <WeekdayPicker
          label={it.daysGroup}
          value={days}
          firstChipRef={firstChip}
          error={error ? it.daysNone : undefined}
          onChange={(next) => {
            setDays(next);
            setError(false);
          }}
        />
      </div>
    </Sheet>
  );
}
