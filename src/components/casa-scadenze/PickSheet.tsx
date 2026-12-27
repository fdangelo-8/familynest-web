"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Chip } from "@/components/ui/Chip/Chip";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { PersonPicker } from "@/components/ui/PersonPicker/PersonPicker";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import type { NestPerson } from "@/components/aggiungi/people";
import { brandText } from "@/lib/brand";
import { it } from "@/lib/i18n/messages/it";

const text = it.deadlines;

/** One choice of the sheet «Nuova scadenza», with the value chosen. */
export type Pick =
  | { kind: "about"; value: string | null }
  | { kind: "reminder"; value: number[] }
  | { kind: "to"; value: string[] }
  | { kind: "sees"; value: boolean };

const TITLES: Record<Pick["kind"], string> = {
  about: text.rowAbout,
  reminder: text.rowReminder,
  to: text.rowTo,
  sees: text.rowSees,
};

const REMINDERS = [
  { days: 30, label: text.remind30 },
  { days: 7, label: text.remind7 },
  { days: 1, label: text.remind1 },
  { days: 0, label: text.remind0 },
] as const;

/**
 * The small sheet of one choice: «Annulla» and «Fatto» («Salva» on the page of
 * a deadline). `onConfirm` says whether the choice was taken: with `false` the
 * sheet stays and says that the save failed.
 */
export function PickSheet({
  initial,
  people,
  actionLabel,
  onConfirm,
  onClose,
}: {
  initial: Pick;
  people: readonly NestPerson[];
  actionLabel: string;
  onConfirm: (pick: Pick) => boolean | Promise<boolean>;
  onClose: () => void;
}) {
  const [pick, setPick] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [closeRequested, setCloseRequested] = useState(false);
  const busyRef = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (failed) alertRef.current?.focus();
  }, [failed]);

  const confirm = () => {
    if (busyRef.current || closeRequested) return;
    const result = onConfirm(pick);
    if (typeof result === "boolean") {
      if (result) setCloseRequested(true);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFailed(false);
    void result.then((saved) => {
      busyRef.current = false;
      setBusy(false);
      if (saved) setCloseRequested(true);
      else setFailed(true);
    });
  };

  let body;
  if (pick.kind === "about") {
    body = (
      <PersonPicker
        single
        initialFocus
        leading={text.aboutHome}
        label={text.pickAbout}
        people={people}
        value={pick.value ? [pick.value] : []}
        onChange={(ids) => setPick({ kind: "about", value: ids[0] ?? null })}
      />
    );
  } else if (pick.kind === "reminder") {
    body = (
      <div className="gruppo-chip" role="group" aria-label={text.pickReminder}>
        {REMINDERS.map(({ days, label }, index) => (
          <Chip
            key={days}
            initialFocus={index === 0}
            pressed={pick.value.includes(days)}
            onClick={() =>
              setPick({
                kind: "reminder",
                value: pick.value.includes(days)
                  ? pick.value.filter((value) => value !== days)
                  : [...pick.value, days].sort((a, b) => b - a),
              })
            }
          >
            {label}
          </Chip>
        ))}
      </div>
    );
  } else if (pick.kind === "to") {
    body = (
      <>
        <PersonPicker
          initialFocus
          label={text.pickTo}
          people={people.filter((person) => person.kind !== "pet")}
          value={pick.value}
          onChange={(value) => setPick({ kind: "to", value })}
        />
        <p className="sottofoglio-scadenza__aiuto">{text.pickToHelp}</p>
      </>
    );
  } else {
    body = (
      <ChoiceGroup
        initialFocus
        label={text.rowSees}
        value={pick.value ? "me" : "all"}
        onChange={(value) => setPick({ kind: "sees", value: value === "me" })}
        options={[
          {
            value: "all",
            title: text.seesAll,
            line: brandText(text.seesAllText),
          },
          { value: "me", title: text.seesMe, line: text.seesMeText },
        ]}
      />
    );
  }

  return (
    <Sheet
      open
      layout="finestra-media"
      title={TITLES[pick.kind]}
      locked={busy}
      closeRequested={closeRequested}
      onClose={onClose}
      footer={
        <SheetFooter
          onCancel={() => setCloseRequested(true)}
          action={{ label: actionLabel, loading: busy, onClick: confirm }}
        />
      }
      data-testid="scadenza-sottofoglio"
    >
      <div className="sottofoglio-scadenza">
        {body}
        {failed ? (
          <Alert variant="errore" alertRef={alertRef} tabIndex={-1}>
            {text.saveFailed}
          </Alert>
        ) : null}
      </div>
    </Sheet>
  );
}
