"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import {
  addChildOrPet,
  addMember,
  updateMember,
} from "@/app/onboarding/persone/actions";
import { Button } from "@/components/ui/Button/Button";
import type {
  ChoosableColor,
  TakenColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { FaceGrid } from "@/components/ui/FaceGrid/FaceGrid";
import { List, ListRow } from "@/components/ui/List/List";
import {
  AddMemberSheet,
  type AddMemberResult,
  type AddMemberValues,
} from "@/components/ui/MemberSheet/AddMemberSheet";
import {
  MemberSheet,
  type MemberKind,
  type MemberSaveResult,
  type MemberValues,
} from "@/components/ui/MemberSheet/MemberSheet";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { brandText } from "@/lib/brand";
import { MAX_HOUSEHOLD_MEMBERS } from "@/lib/household-limits";
import { it } from "@/lib/i18n/messages/it";
import type { Database } from "@/types/database";
import { CALENDAR_PATH } from "./invite-routes";
import { peopleAbove, peoplePhrase } from "./people-texts";
import { BackArrow, StepFooter, StepFrame, StepHeading } from "./StepFrame";

const text = it.onboarding;

/** One member of the Nest as the page needs it. No account id, no email. */
export type Person = {
  id: string;
  name: string;
  color: ChoosableColor;
  kind: MemberKind;
  birthDate: string | null;
  /** Has a FamilyNest account (always an adult) */
  hasAccount: boolean;
  /** Line under the name, already worded */
  info: string;
  /** Two letters when someone shares the first one */
  initials?: string;
};

type HouseholdType = Database["public"]["Enums"]["household_type"];

type SheetState =
  | { kind: "add"; taken: TakenColor[] }
  | { kind: "edit"; person: Person; taken: TakenColor[] };

const BACK_HREF = "/onboarding?cambia=1";

/**
 * Step 2 of the first start (A21 #554 §4): the people and pets of the Nest.
 * Faces on a phone, rows on a computer. «Continua» writes nothing.
 */
export function PeopleStep({
  householdType,
  people,
  surname,
}: {
  householdType: HouseholdType;
  people: Person[];
  /** Name of the Nest for the phrase of the scene; null without a surname */
  surname: string | null;
}) {
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Who was already there when the page opened: the others fade in.
  const [first] = useState(() => new Set(people.map((person) => person.id)));
  // Only the answer of step 1 counts, not the people added here (#13).
  const total = householdType === "single" ? 3 : 4;
  const full = people.length >= MAX_HOUSEHOLD_MEMBERS;
  const defaultKind: MemberKind =
    householdType === "family_with_children" ? "child" : "adult";

  const takenBy = (others: Person[]): TakenColor[] =>
    others.map((person) => ({ color: person.color, by: person.name }));

  const refresh = () => startTransition(() => router.refresh());
  // The list is out of date after a refused save (Nest already full).
  const stale = useRef(false);
  // The tenth member leaves no «Aggiungi» to go back to: focus goes to Continua.
  const focusContinue = useRef(false);
  const continueRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (sheet !== null || !focusContinue.current) return;
    focusContinue.current = false;
    continueRef.current?.focus();
  }, [sheet]);

  function openAdd() {
    setAnnouncement("");
    setSheet({ kind: "add", taken: takenBy(people) });
  }

  function openEdit(id: string) {
    const person = people.find((other) => other.id === id);
    if (!person) return;
    setAnnouncement("");
    setSheet({
      kind: "edit",
      person,
      taken: takenBy(people.filter((other) => other.id !== id)),
    });
  }

  async function add(values: AddMemberValues): Promise<AddMemberResult> {
    const result =
      values.kind === "adult"
        ? await addMember({
            name: values.name,
            kind: values.kind,
            birthDate: null,
            color: values.color,
          })
        : await addChildOrPet(values);
    if (!result.ok && result.reason === "full") stale.current = true;
    return result;
  }

  function added(values: AddMemberValues) {
    setAnnouncement(brandText(text.people.added, { name: values.name }));
    if (people.length + 1 >= MAX_HOUSEHOLD_MEMBERS) {
      focusContinue.current = true;
    }
    refresh();
  }

  function update(values: MemberValues): Promise<MemberSaveResult> {
    if (sheet?.kind !== "edit") {
      return Promise.resolve({ ok: false, reason: "server" });
    }
    return updateMember(sheet.person.id, values);
  }

  function updated() {
    setAnnouncement(text.people.saved);
    refresh();
  }

  function onClose() {
    setSheet(null);
    if (stale.current) {
      stale.current = false;
      refresh();
    }
  }

  const listName = brandText(text.people.listName);

  return (
    <StepFrame
      phrase={peoplePhrase(surname)}
      current={2}
      total={total}
      back={<BackArrow href={BACK_HREF} />}
    >
      <div role="status">
        <VisuallyHidden>{announcement}</VisuallyHidden>
      </div>
      <StepHeading
        above={peopleAbove(householdType)}
        title={brandText(text.people.title)}
        text={brandText(text.people.intro)}
      />
      <div className="passo-avvio__contenuto">
        <FaceGrid
          className="passo-avvio__solo-telefono"
          label={listName}
          people={people.map((person) => ({
            id: person.id,
            name: person.name,
            color: person.color,
            line: person.info,
            initials: person.initials,
            entering: !first.has(person.id),
          }))}
          onSelect={openEdit}
          onAdd={full ? undefined : openAdd}
          addLabel={text.people.add}
          addLine={text.people.addLine}
        />
        <div className="passo-avvio__solo-computer">
          <List flush aria-label={listName}>
            {people.map((person) => (
              <ListRow
                key={person.id}
                avatar={{
                  name: person.name,
                  color: person.color,
                  initials: person.initials,
                }}
                title={person.name}
                text={person.info}
                onClick={() => openEdit(person.id)}
                trailing={
                  <span className="passo-avvio__cambia">
                    {text.people.change}
                  </span>
                }
              />
            ))}
          </List>
          {full ? null : (
            <Button
              variant="link"
              className="passo-avvio__aggiungi"
              onClick={openAdd}
            >
              {text.people.addFull}
            </Button>
          )}
        </div>
      </div>
      <StepFooter>
        <Button
          variant="secondary"
          small
          href={BACK_HREF}
          className="passo-avvio__solo-computer"
        >
          {text.back}
        </Button>
        <Button
          small
          buttonRef={continueRef}
          onClick={() => router.push(CALENDAR_PATH)}
          className="passo-avvio__principale"
        >
          {text.next}
        </Button>
      </StepFooter>

      <AddMemberSheet
        open={sheet?.kind === "add"}
        defaultKind={defaultKind}
        taken={sheet?.taken ?? []}
        onSave={add}
        onSaved={added}
        onClose={onClose}
      />
      <MemberSheet
        open={sheet?.kind === "edit"}
        mode="edit"
        member={
          sheet?.kind === "edit"
            ? {
                name: sheet.person.name,
                kind: sheet.person.kind,
                color: sheet.person.color,
                birthDate: sheet.person.birthDate,
                hasAccount: sheet.person.hasAccount,
              }
            : undefined
        }
        defaultKind={defaultKind}
        taken={sheet?.taken ?? []}
        onSave={update}
        onSaved={updated}
        onClose={onClose}
      />
    </StepFrame>
  );
}
