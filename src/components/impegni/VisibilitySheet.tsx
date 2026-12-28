"use client";

import { useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import { PeopleChips } from "@/components/evento-modulo/EventFormFields";
import type { EventMember } from "@/components/evento-modulo/model";
import { saveImportedVisibility } from "./imported-visibility";
import { initialValues } from "./model";
import type { DetailOccurrence } from "./occurrence";
import { saveEvent, saveVisibility, type SaveOutcome } from "./save";

const m = it.impegno;

// Dialog of an event that repeats. Texts live here until #826 moves them to it.ts.
const ASK_TEXT =
  "Questo impegno si ripete. Puoi cambiare chi lo vede da questa volta in poi, oppure per tutto l'impegno. Giorni, orari e luoghi non cambiano.";
const ASK_FOLLOWING = "Solo da questa volta in poi";
const ASK_ALL = "Tutto l'impegno";

type Choice = "household" | "busy" | "selected";

// The line under each card, as in ap1-40.
const LINES: Record<Choice, string> = {
  household: "Compare nel calendario di tutti.",
  busy: "Gli altri vedono soltanto che sei occupato, senza titolo né luogo.",
  selected: "Scegli chi lo vede; per gli altri sei occupato.",
};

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
 * author. An event that does not repeat saves like «Modifica» (the rest of the
 * event goes back as it was); one that repeats asks which times change and
 * calls `update_event_visibility`, which touches nothing else (#833).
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
  const [asking, setAsking] = useState(false);
  const busy = useRef(false);
  const candidates = members.filter(
    (member) => member.kind === "adult" && member.id !== meId,
  );

  const needsPeople = choice === "selected" && viewers.length === 0;

  // An event that repeats asks which times change (#833); an imported one
  // changes only as a whole, so it never asks.
  const repeats = occurrence.recurrence !== "none" && !imported;

  /** «Solo da questa volta in poi» / «Tutto l'impegno»: false keeps the dialog open. */
  async function saveRepeating(scope: "following" | "all") {
    const outcome = await saveVisibility(createClient(), occurrence, scope, {
      visibility: choice,
      viewerIds: choice === "selected" ? viewers : [],
    });
    if (outcome.ok) {
      await onSaved({ id: outcome.id, day: outcome.day });
      setLeaving(true);
      return undefined;
    }
    if (outcome.reason === "missing") {
      onMissing();
      return undefined;
    }
    return false;
  }

  async function save() {
    if (busy.current || needsPeople) return;
    if (repeats) {
      setFailed(false);
      setAsking(true);
      return;
    }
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
    <>
      <Sheet
        open
        onClose={onClose}
        title={m.rowVisibility}
        locked={saving || asking}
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
              {
                value: "household",
                title: m.visibilityHousehold,
                line: LINES.household,
                icon: "users",
              },
              {
                value: "busy",
                title: m.visibilityMe,
                line: LINES.busy,
                icon: "lock",
              },
              ...(imported
                ? []
                : [
                    {
                      value: "selected",
                      title: m.visibilitySome,
                      line: LINES.selected,
                      icon: "users-group" as const,
                    },
                  ]),
            ]}
            disabled={saving}
          />
          {choice === "selected" ? (
            <PeopleChips
              id="impegno-chi-lo-vede-persone"
              label={m.visibilitySome}
              people={candidates}
              meId={meId}
              isPressed={(member) => viewers.includes(member.id)}
              onToggle={(member) =>
                setViewers((current) =>
                  current.includes(member.id)
                    ? current.filter((id) => id !== member.id)
                    : [...current, member.id],
                )
              }
              disabled={saving}
            />
          ) : null}
          {failed ? (
            <Alert variant="errore" data-testid="impegno-errore">
              {m.saveFailed}
            </Alert>
          ) : null}
        </div>
      </Sheet>
      <ConfirmDialog
        open={asking}
        aboveSheet
        onClose={() => setAsking(false)}
        title={t(m.saveTitle, { title: occurrence.title })}
        text={ASK_TEXT}
        actions={[
          {
            label: ASK_FOLLOWING,
            variant: "primary",
            onClick: () => saveRepeating("following"),
          },
          {
            label: ASK_ALL,
            variant: "secondary",
            onClick: () => saveRepeating("all"),
          },
        ]}
        errorText={m.saveFailed}
        data-testid="impegno-dialogo"
      />
    </>
  );
}
