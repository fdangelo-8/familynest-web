"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { TextField } from "@/components/ui/Field/Field";
import { useIsDesktop } from "@/components/ui/overlay";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { t } from "@/lib/i18n";
import { updateWishlistIdea } from "./api";
import { it } from "./messages/it";
import {
  IDEA_MAX,
  NOTE_MAX,
  normalizeText,
  type IdeaDetail,
  type Occasion,
  type Pill,
} from "./model";

type Failure = "network" | "server";

/**
 * Sheet «Modifica l'idea» (A15 #548, part 3; phone: tall bottom sheet,
 * computer: window). The fields start from the values of the idea: «Che cosa»,
 * «Occasione», «Nota» and «Solo per noi». Price and link are not changed here
 * (the function of the database does not take them). The save always sends
 * every field, so «Solo per noi» is never wiped by a save that does not touch it.
 */
export function EditIdeaSheet({
  idea,
  childName,
  pills,
  onClose,
  onSaved,
  onGone,
}: {
  idea: IdeaDetail;
  childName: string;
  /** The occasions to choose from («Compleanno» only with a birth date) */
  pills: readonly Pill[];
  onClose: () => void;
  /** The idea is saved: the page reads again and says «Modifiche salvate» */
  onSaved: (occasion: Occasion) => Promise<unknown>;
  /** The idea is gone (deleted by someone else) */
  onGone: () => void;
}) {
  const base = useId();
  const formId = `${base}-form`;
  const whatId = `${base}-che-cosa`;
  const occasionLabelId = `${base}-occasione`;
  const desktop = useIsDesktop();
  const busy = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);

  const [what, setWhat] = useState(idea.title);
  const [occasion, setOccasion] = useState<Occasion>(idea.occasion);
  const [note, setNote] = useState(idea.note ?? "");
  const [privateNote, setPrivateNote] = useState(idea.privateNote ?? "");
  const [whatError, setWhatError] = useState<string | undefined>();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // The occasion of the idea is always there, also if its pill is not.
  const choices: readonly Pill[] = pills.some(
    (pill) => pill.occasion === idea.occasion,
  )
    ? pills
    : [
        ...pills,
        { occasion: idea.occasion, label: it.subBirthday, dayKey: null },
      ];

  async function submit() {
    if (busy.current) return;
    setFailure(null);
    const whatText = normalizeText(what);
    if (whatText === "") {
      setWhatError(t(it.errorWhat, { name: childName }));
      document.getElementById(whatId)?.focus();
      return;
    }
    setWhatError(undefined);

    busy.current = true;
    setSaving(true);
    const result = await updateWishlistIdea({
      itemId: idea.id,
      title: whatText,
      note: normalizeText(note),
      occasion,
      privateNote: normalizeText(privateNote),
    });

    if (result.ok) {
      await onSaved(occasion);
      // Stays «saving» until the sheet has left: no second request.
      setLeaving(true);
      return;
    }
    if (result.reason === "gone") {
      onGone();
      return;
    }
    busy.current = false;
    setSaving(false);
    setFailure(result.reason);
    // The notice takes the focus (it is the first thing of the body).
    requestAnimationFrame(() => alertRef.current?.focus());
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const primary = (
    <Button
      type="submit"
      form={formId}
      full={!desktop}
      loading={saving}
      data-testid="idea-salva"
    >
      {it.save}
    </Button>
  );
  const footer = desktop ? (
    <>
      <Button
        variant="secondary"
        inactive={saving}
        onClick={() => setLeaving(true)}
      >
        {it.cancel}
      </Button>
      {primary}
    </>
  ) : (
    primary
  );

  const failureText =
    failure === "network"
      ? it.saveNetwork
      : failure === "server"
        ? it.saveServer
        : null;

  return (
    <Sheet
      open
      tall
      onClose={onClose}
      title={it.sheetEditTitle}
      footer={footer}
      locked={saving}
      closeRequested={leaving}
      data-testid="idea-modifica"
    >
      <form
        id={formId}
        className="modulo-foglio"
        method="post"
        noValidate
        onSubmit={onSubmit}
      >
        {failureText ? (
          <Alert variant="errore" alertRef={alertRef} tabIndex={-1}>
            {failureText}
          </Alert>
        ) : null}
        <TextField
          id={whatId}
          label={it.fieldWhat}
          data-autofocus
          autoComplete="off"
          maxLength={IDEA_MAX}
          value={what}
          error={whatError}
          onChange={(event) => setWhat(event.target.value)}
        />
        <div className="sottofoglio__gruppo">
          <p className="sottofoglio__etichetta" id={occasionLabelId}>
            {it.fieldOccasion}
          </p>
          <ChipGroup aria-labelledby={occasionLabelId}>
            {choices.map((pill) => (
              <Chip
                key={pill.occasion}
                pressed={occasion === pill.occasion}
                onClick={() => setOccasion(pill.occasion)}
              >
                {pill.occasion === "birthday" ? it.subBirthday : pill.label}
              </Chip>
            ))}
          </ChipGroup>
        </div>
        <TextField
          label={it.fieldNote}
          help={it.fieldNoteHelp}
          autoComplete="off"
          maxLength={NOTE_MAX}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <TextField
          label={it.fieldPrivate}
          help={it.fieldPrivateHelp}
          autoComplete="off"
          maxLength={NOTE_MAX}
          value={privateNote}
          onChange={(event) => setPrivateNote(event.target.value)}
        />
      </form>
    </Sheet>
  );
}
