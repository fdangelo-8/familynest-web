"use client";

import { useRef, useState } from "react";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { plural } from "@/lib/i18n";
import { it } from "./messages/it";
import { clearAllLine } from "./model";

export type ClearChoice = "taken" | "all";

/** What the page showed when «Svuota» was touched: the numbers stay these. */
export type ClearSnapshot = {
  toTake: number;
  taken: number;
  /** Keys of the taken rows that were shown */
  takenKeys: string[];
};

/**
 * The sheet «Svuota la lista»: two cards, «Togli le cose prese» and «Svuota
 * tutta la lista». Taking out the taken ones starts at once (`onTakeOut`);
 * for the whole list the sheet only closes and says which choice was made
 * (`onClose("all")`), the page then asks for the confirmation.
 */
export function ClearSheet({
  snapshot,
  offline,
  onTakeOut,
  onClose,
}: {
  snapshot: ClearSnapshot;
  /** No connection: emptying everything needs it, the rows taken do not */
  offline: boolean;
  onTakeOut: () => void;
  onClose: (chosen: ClearChoice | null) => void;
}) {
  const takenDisabled = snapshot.taken === 0;
  const allDisabled = offline;
  const [picked, setPicked] = useState<ClearChoice>(
    takenDisabled ? "all" : "taken",
  );
  const [closeRequested, setCloseRequested] = useState(false);
  const chosen = useRef<ClearChoice | null>(null);

  // When the network comes or goes the cards follow it: a choice that becomes
  // disabled passes to the other one.
  let value = picked;
  if (value === "taken" && takenDisabled && !allDisabled) value = "all";
  else if (value === "all" && allDisabled && !takenDisabled) value = "taken";
  const inactive = value === "taken" ? takenDisabled : allDisabled;

  const finish = (choice: ClearChoice | null) => {
    chosen.current = choice;
    setCloseRequested(true);
  };

  return (
    <Sheet
      open
      title={it.clear.title}
      layout="finestra-media"
      closeRequested={closeRequested}
      onClose={() => onClose(chosen.current)}
      footer={
        <SheetFooter
          onCancel={() => finish(null)}
          action={{
            label: value === "taken" ? it.clear.taken : it.clear.all,
            inactive,
            onClick: () => {
              if (inactive) return;
              if (value === "taken") onTakeOut();
              finish(value);
            },
          }}
        />
      }
      data-testid="spesa-svuota-foglio"
    >
      <ChoiceGroup
        label={it.clear.groupLabel}
        value={value}
        onChange={(next) => setPicked(next as ClearChoice)}
        initialFocus
        options={[
          {
            value: "taken",
            title: it.clear.taken,
            line: takenDisabled
              ? it.clear.noneTaken
              : plural(it.clear.takenLine, snapshot.taken),
            icon: "circle-check",
            disabled: takenDisabled,
          },
          {
            value: "all",
            title: it.clear.all,
            line: allDisabled
              ? it.clear.needsNetwork
              : clearAllLine(snapshot.toTake, snapshot.taken),
            icon: "trash-2",
            disabled: allDisabled,
          },
        ]}
        data-testid="spesa-svuota-scelte"
      />
    </Sheet>
  );
}
