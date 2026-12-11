"use client";

import { useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { it } from "./messages/it";
import type { Failure, SaveResult } from "./model";

export type NewEventVisibility = "household" | "busy";

/**
 * The sheet «Un impegno nuovo nasce» (§8): two cards. Touching one saves and
 * closes, with no «Fatto». The sheet stays open when the saving fails.
 */
export function VisibilitySheet({
  value,
  onSave,
  onClose,
}: {
  value: NewEventVisibility;
  onSave: (value: NewEventVisibility) => Promise<SaveResult>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(value);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const saving = useRef(false);

  async function choose(next: NewEventVisibility) {
    if (saving.current) return;
    if (next === value) {
      setClosing(true);
      return;
    }
    setFailure(null);
    setChosen(next);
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
    if (result.ok) {
      setClosing(true);
    } else {
      setChosen(value);
      setFailure(result.reason);
    }
  }

  return (
    <Sheet
      open
      title={it.visibilityGroup}
      onClose={onClose}
      closeRequested={closing}
      locked={busy}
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
        <ChoiceGroup
          label={it.visibilityGroup}
          value={chosen}
          busy={busy}
          onChange={(next) =>
            void choose(next === "busy" ? "busy" : "household")
          }
          options={[
            {
              value: "household",
              title: it.visibilityAll,
              line: it.visibilityAllLine,
              icon: "eye",
            },
            {
              value: "busy",
              title: it.visibilityMe,
              line: it.visibilityMeLine,
              icon: "eye-off",
            },
          ]}
        />
      </div>
    </Sheet>
  );
}
