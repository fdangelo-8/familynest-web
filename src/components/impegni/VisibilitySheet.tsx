"use client";

import { useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { PersonPicker } from "@/components/ui/PersonPicker/PersonPicker";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import type { EventMember } from "@/components/evento-modulo/model";
import { saveImportedVisibility } from "./also-on";
import { initialValues } from "./model";
import type { DetailOccurrence } from "./occurrence";
import { saveEvent, type SaveOutcome } from "./save";

const m = it.impegno;

type Choice = "household" | "busy" | "selected";

export type VisibilitySheetProps = {
  open: boolean;
  onClose: () => void;
  occurrence: DetailOccurrence;
  members: ReadonlyArray<EventMember>;
  meId: string;
  /** The event comes from a linked calendar: only the word can change */
  imported: boolean;
  onSaved: (saved: { id: string; day: string }) => Promise<void>;
  onMissing: () => void;
};

/**
 * «Chi lo vede» opened from «Cambia» of the detail (`ap1-40`), only for the
 * author. It saves like «Modifica»: the rest of the event goes back as it was.
 */
export function VisibilitySheet(props: VisibilitySheetProps) {
  if (!props.open) return null;
  return <VisibilitySheetOpen {...props} />;
}

function VisibilitySheetOpen({
  onClose,
  occurrence,
  members,
  meId,
  imported,
  onSaved,
  onMissing,
}: VisibilitySheetProps) {
  const [choice, setChoice] = useState<Choice>(
    occurrence.visibility === "household"
      ? "household"
      : occurrence.visibility === "selected"
        ? "selected"
        : "busy",
  );
  const [viewers, setViewers] = useState<string[]>(occurrence.viewerIds ?? []);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const candidates = members.filter(
    (member) => member.kind === "adult" && member.id !== meId,
  );

  const needsPeople = choice === "selected" && viewers.length === 0;

  async function save() {
    if (busy.current || needsPeople) return;
    busy.current = true;
    setSaving(true);
    setFailed(false);
    // An imported event changes only here, and only this word.
    const outcome: SaveOutcome = imported
      ? (await saveImportedVisibility(
          createClient(),
          occurrence.id,
          choice,
        )) === "ok"
        ? { ok: true, id: occurrence.id, day: occurrence.occurrenceDate }
        : { ok: false, reason: "failed" }
      : await saveEvent(
          createClient(),
          occurrence,
          initialValues(occurrence),
          {
            start: new Date(occurrence.startsAt),
            end: new Date(occurrence.endsAt),
          },
          "following",
          members,
          {
            visibility: choice,
            viewerIds: choice === "selected" ? viewers : [],
          },
        );
    if (outcome.ok) {
      await onSaved({ id: outcome.id, day: outcome.day });
      setLeaving(true);
      return;
    }
    busy.current = false;
    setSaving(false);
    if (outcome.reason === "missing") {
      onMissing();
      return;
    }
    setFailed(true);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={m.rowVisibility}
      locked={saving}
      closeRequested={leaving}
      footer={
        <SheetFooter
          onCancel={() => setLeaving(true)}
          action={{
            label: m.ridesDone,
            onClick: () => void save(),
            loading: saving,
            inactive: needsPeople,
          }}
        />
      }
      data-testid="impegno-chi-lo-vede"
    >
      <div className="modulo-foglio">
        <ChoiceGroup
          label={m.rowVisibility}
          value={choice}
          onChange={(value) => setChoice(value as Choice)}
          options={[
            { value: "household", title: m.visibilityHousehold },
            { value: "busy", title: m.visibilityMe },
            ...(imported
              ? []
              : [{ value: "selected", title: m.visibilitySome }]),
          ]}
          disabled={saving}
        />
        {choice === "selected" ? (
          <PersonPicker
            label={m.visibilitySome}
            people={candidates}
            value={viewers}
            onChange={setViewers}
            size="small"
          />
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
