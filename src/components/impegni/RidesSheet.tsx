"use client";

import { useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Chip } from "@/components/ui/Chip/Chip";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { formatDayNumber } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import type { EventMember } from "@/components/evento-modulo/model";
import { ridePeople } from "./detail-model";
import type { DetailOccurrence } from "./occurrence";
import { saveRides } from "./save";

const m = it.impegno;

/** The choice of one row: a person, «Da decidere» or nobody. */
type Choice = { id: string | null; undecided: boolean };

export type RidesSheetProps = {
  open: boolean;
  onClose: () => void;
  occurrence: DetailOccurrence;
  members: ReadonlyArray<EventMember>;
  /** The change is saved: the page reads the occurrence again and shows the message */
  onSaved: () => Promise<void>;
  /** The event turned out to be gone */
  onMissing: () => void;
};

/**
 * «Chi porta e chi riprende» opened from the detail (`ap1-39`): changes only
 * the day of the occurrence open on the page. For every day the person uses
 * «Modifica». The state starts again every time it opens.
 */
export function RidesSheet(props: RidesSheetProps) {
  if (!props.open) return null;
  return <RidesSheetOpen {...props} />;
}

function RidesSheetOpen({
  onClose,
  occurrence,
  members,
  onSaved,
  onMissing,
}: RidesSheetProps) {
  const base = useId();
  const [carry, setCarry] = useState<Choice>({
    id: occurrence.escortMemberId,
    undecided: occurrence.escortUndecided,
  });
  const [pickup, setPickup] = useState<Choice>({
    id: occurrence.pickupMemberId,
    undecided: occurrence.pickupUndecided,
  });
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const people = ridePeople(occurrence, members);

  async function save() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setFailed(false);
    const outcome = await saveRides(createClient(), occurrence, {
      escortId: carry.id,
      escortUndecided: carry.undecided,
      pickupId: pickup.id,
      pickupUndecided: pickup.undecided,
    });
    if (outcome.ok) {
      await onSaved();
      setLeaving(true);
      return; // stays busy until the sheet has left
    }
    busy.current = false;
    setSaving(false);
    if (outcome.reason === "missing") {
      onMissing();
      return;
    }
    setFailed(true);
  }

  const group = (
    label: string,
    choice: Choice,
    change: (next: Choice) => void,
  ) => {
    // An id has no spaces: `aria-labelledby` would read it as several.
    const labelId = `${base}-${label.replace(/\s+/g, "-")}`;
    return (
      <div className="campo">
        <span className="campo__etichetta" id={labelId}>
          {label}
        </span>
        <div className="gruppo-chip" role="group" aria-labelledby={labelId}>
          {people.map((person) => (
            <Chip
              key={person.id}
              person
              pressed={!choice.undecided && choice.id === person.id}
              leading={
                <Avatar
                  name={person.name}
                  color={person.color}
                  size="xs"
                  nameShown
                />
              }
              onClick={() =>
                change(
                  !choice.undecided && choice.id === person.id
                    ? { id: null, undecided: false }
                    : { id: person.id, undecided: false },
                )
              }
            >
              {person.name}
            </Chip>
          ))}
          <Chip
            pressed={choice.undecided}
            onClick={() =>
              change(
                choice.undecided
                  ? { id: null, undecided: false }
                  : { id: null, undecided: true },
              )
            }
          >
            {m.undecided}
          </Chip>
        </div>
      </div>
    );
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={m.sectionRides}
      locked={saving}
      closeRequested={leaving}
      footer={
        <SheetFooter
          onCancel={() => setLeaving(true)}
          action={{
            label: m.ridesDone,
            onClick: () => void save(),
            loading: saving,
          }}
        />
      }
      data-testid="impegno-porta-riprende"
    >
      <div className="modulo-foglio">
        {group(m.rowCarry, carry, setCarry)}
        {group(m.rowPickup, pickup, setPickup)}
        {occurrence.recurrence !== "none" ? (
          <p className="t-nota t-secondario">
            {t(m.ridesOnlyOnce, {
              day: formatDayNumber(occurrence.startsAt, { capitalized: false }),
            })}
          </p>
        ) : null}
        {failed ? (
          <Alert variant="errore" data-testid="impegno-errore">
            {m.saveFailed}
          </Alert>
        ) : null}
      </div>
    </Sheet>
  );
}
