"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { addWishlistIdea } from "@/app/(app)/figli/[id]/lista-desideri/actions";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Chip, ChipGroup } from "@/components/ui/Chip/Chip";
import { FieldGroup, TextField } from "@/components/ui/Field/Field";
import { useIsDesktop } from "@/components/ui/overlay";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import {
  IDEA_MAX,
  LINK_MAX,
  NOTE_MAX,
  isShopAddress,
  normalizeText,
  parsePrice,
  type Occasion,
  type Pill,
} from "./model";

type Failure = "network" | "server" | "limit";
type Errors = { what?: string; price?: string; link?: string };

/**
 * Sheet «Nuova idea per {nome}» (A15 #548, spec §6; phone: tall bottom sheet,
 * computer: window). Every opening starts from empty fields, with the
 * occasion of the chosen pill. The server action reads the link, if any, and
 * writes the idea.
 */
export function AddIdeaSheet({
  childId,
  childName,
  pills,
  initialOccasion,
  onClose,
  onAdded,
}: {
  childId: string;
  childName: string;
  /** The occasions to choose from («Compleanno» only with a birth date) */
  pills: readonly Pill[];
  initialOccasion: Occasion;
  onClose: () => void;
  /** The idea is saved: the page reads the list again and moves the pill */
  onAdded: (occasion: Occasion) => Promise<unknown>;
}) {
  const base = useId();
  const formId = `${base}-form`;
  const whatId = `${base}-che-cosa`;
  const occasionLabelId = `${base}-occasione`;
  const priceId = `${base}-prezzo`;
  const linkId = `${base}-link`;
  const desktop = useIsDesktop();
  const busy = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);

  const [what, setWhat] = useState("");
  const [occasion, setOccasion] = useState<Occasion>(initialOccasion);
  const [note, setNote] = useState("");
  const [privateNote, setPrivateNote] = useState("");
  const [price, setPrice] = useState("");
  const [link, setLink] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const focusField = (id: string) => document.getElementById(id)?.focus();

  async function submit() {
    if (busy.current) return;
    setFailure(null);

    const whatText = normalizeText(what);
    const linkText = normalizeText(link);
    const priceText = normalizeText(price);
    const found: Errors = {};
    let first: string | null = null;
    if (whatText === "" && linkText === "") {
      found.what = t(it.errorWhat, { name: childName });
      first = whatId;
    }
    if (priceText !== "" && parsePrice(priceText) === null) {
      found.price = it.errorPrice;
      first ??= priceId;
    }
    if (linkText !== "" && !isShopAddress(linkText)) {
      found.link = it.errorLink;
      first ??= linkId;
    }
    setErrors(found);
    if (first) {
      focusField(first);
      return;
    }

    busy.current = true;
    setSaving(true);
    let result: Awaited<ReturnType<typeof addWishlistIdea>>;
    try {
      result = await addWishlistIdea({
        childId,
        idea: whatText,
        occasion,
        note: normalizeText(note),
        privateNote: normalizeText(privateNote),
        price: priceText,
        link: linkText,
      });
    } catch {
      result = { ok: false, reason: "network" };
    }

    if (result.ok) {
      await onAdded(result.occasion);
      // Stays «saving» until the sheet has left: no second request.
      setLeaving(true);
      return;
    }

    busy.current = false;
    setSaving(false);
    if (result.reason === "empty") {
      setErrors({ what: t(it.errorWhat, { name: childName }) });
      focusField(whatId);
    } else if (result.reason === "invalid-price") {
      setErrors({ price: it.errorPrice });
      focusField(priceId);
    } else if (result.reason === "invalid-link") {
      setErrors({ link: it.errorLink });
      focusField(linkId);
    } else {
      setFailure(result.reason);
      // The notice takes the focus (it is the first thing of the body).
      requestAnimationFrame(() => alertRef.current?.focus());
    }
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
      data-testid="idea-aggiungi"
    >
      {it.submit}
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
    failure === "limit"
      ? it.limit
      : failure === "network"
        ? it.saveNetwork
        : failure === "server"
          ? it.saveServer
          : null;

  return (
    <Sheet
      open
      tall
      onClose={onClose}
      title={t(it.sheetTitle, { name: childName })}
      footer={footer}
      locked={saving}
      closeRequested={leaving}
      data-testid="idea-foglio"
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
          error={errors.what}
          onChange={(event) => setWhat(event.target.value)}
        />
        <div className="sottofoglio__gruppo">
          <p className="sottofoglio__etichetta" id={occasionLabelId}>
            {it.fieldOccasion}
          </p>
          <ChipGroup aria-labelledby={occasionLabelId}>
            {pills.map((pill) => (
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
        <FieldGroup>
          <TextField
            id={priceId}
            label={it.fieldPrice}
            suffix={it.fieldPriceSuffix}
            inputMode="decimal"
            autoComplete="off"
            value={price}
            error={errors.price}
            onChange={(event) => setPrice(event.target.value)}
          />
          <TextField
            id={linkId}
            label={it.fieldLink}
            type="url"
            inputMode="url"
            autoComplete="off"
            maxLength={LINK_MAX}
            value={link}
            error={errors.link}
            onChange={(event) => setLink(event.target.value)}
          />
        </FieldGroup>
      </form>
    </Sheet>
  );
}
