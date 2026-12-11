"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toDateFieldValue } from "@/lib/datetime";
import { it } from "@/lib/i18n/messages/it";
import {
  MEMBER_BIRTH_HELP,
  MEMBER_BIRTH_LABEL,
  MEMBER_COLOR_HELP,
  MEMBER_COLOR_LABEL,
  MEMBER_COLOR_TAKEN_ERROR,
  MEMBER_DATE_ERROR,
  MEMBER_FAILURE_TEXT,
  MEMBER_KIND_LABEL,
  MEMBER_KIND_OPTIONS,
  MEMBER_NAME_ERROR,
  MEMBER_NAME_LABEL,
  MEMBER_NAME_MAX_LENGTH,
  type MemberFailure,
} from "@/lib/member-texts";
import { Alert } from "../Alert/Alert";
import { Button } from "../Button/Button";
import { Chip, ChipGroup } from "../Chip/Chip";
import {
  ColorChoice,
  firstFreeColor,
  type ChoosableColor,
  type TakenColor,
} from "../ColorChoice/ColorChoice";
import { DateField, TextField } from "../Field/Field";
import { Icon } from "../Icon/Icon";
import { SegmentedControl } from "../SegmentedControl/SegmentedControl";
import { Sheet, SheetFooter } from "../Sheet/Sheet";
import type { MemberKind } from "./MemberSheet";

/** Species of a pet, the values of the `pet_species` enum. */
export type PetSpecies = "dog" | "cat" | "other";

/** What the user chose. `birthDate` is `YYYY-MM-DD` or `null` (always `null` for adults and pets). */
export type AddMemberValues = {
  kind: MemberKind;
  name: string;
  color: ChoosableColor;
  birthDate: string | null;
  /** Only for a pet, and `null` when none was chosen */
  species: PetSpecies | null;
};

/**
 * Outcome of saving, decided by the page (the sheet never talks to the
 * database): `color-taken` (23505), `full` (Nest with 10 members), `network`
 * (status 0) and `server` (any other failure).
 */
export type AddMemberResult =
  | { ok: true }
  | { ok: false; reason: "color-taken" | "full" | "network" | "server" };

export type AddMemberSheetProps = {
  open: boolean;
  /** Runs after the sheet has left (X, Esc, veil, drag, «Annulla» or after saving) */
  onClose: () => void;
  /** Kinds the user can choose, in order. With only one, «Chi è» is not shown. All three by default. */
  kinds?: ReadonlyArray<MemberKind>;
  /** Kind chosen at the opening; if it is not in `kinds`, the first of `kinds` */
  defaultKind?: MemberKind;
  /** Title of the sheet; «Aggiungi una persona o un animale» by default */
  title?: string;
  /** Colours of the OTHER members of the Nest */
  taken: ReadonlyArray<TakenColor>;
  /** Saves. The page decides the Nest and writes (`add_household_member`); the sheet writes nothing. */
  onSave: (values: AddMemberValues) => Promise<AddMemberResult>;
  /** Runs once, right after a successful save, before the sheet leaves */
  onSaved?: (values: AddMemberValues) => void;
  /**
   * Values filled at the opening, for the gallery. The pages leave it out:
   * the sheet starts empty, with the first free colour chosen.
   */
  initialValues?: {
    name?: string;
    birthDate?: string;
    species?: PetSpecies;
    color?: ChoosableColor;
  };
  /** Opens with the error of the empty name shown, for the gallery (the tavola of the error). */
  initialNameError?: boolean;
};

const ALL_KINDS: ReadonlyArray<MemberKind> = ["adult", "child", "pet"];
const SPECIES: ReadonlyArray<{ value: PetSpecies; icon?: "dog" | "cat" }> = [
  { value: "dog", icon: "dog" },
  { value: "cat", icon: "cat" },
  { value: "other" },
];

/**
 * Sheet «Aggiungi una persona o un animale» (A13 and A21): kind, name, birth
 * date (children), species (pets) and colour. Bottom sheet on the phone,
 * window with the computer shape. The state starts again at every opening.
 */
export function AddMemberSheet(props: AddMemberSheetProps) {
  if (!props.open) return null;
  return <AddMemberSheetOpen {...props} />;
}

function AddMemberSheetOpen({
  onClose,
  kinds: kindsProp,
  defaultKind,
  title = it.addMember.title,
  taken,
  onSave,
  onSaved,
  initialValues,
  initialNameError,
}: AddMemberSheetProps) {
  const base = useId();
  const formId = `${base}-form`;
  const nameId = `${base}-nome`;
  const colorHelpId = `${base}-colore-aiuto`;
  const colorErrorId = `${base}-colore-errore`;
  const colorRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const kinds = kindsProp && kindsProp.length > 0 ? kindsProp : ALL_KINDS;
  const [kind, setKind] = useState<MemberKind>(
    defaultKind && kinds.includes(defaultKind) ? defaultKind : kinds[0]!,
  );
  const [name, setName] = useState(initialValues?.name ?? "");
  const [birthDate, setBirthDate] = useState(initialValues?.birthDate ?? "");
  const [species, setSpecies] = useState<PetSpecies | null>(
    initialValues?.species ?? null,
  );
  const [color, setColor] = useState<ChoosableColor | null>(
    () => initialValues?.color ?? firstFreeColor(taken),
  );
  // Colours found taken while saving (another tab), on top of `taken`.
  const [justTaken, setJustTaken] = useState<ChoosableColor[]>([]);
  const [nameError, setNameError] = useState<string | undefined>(
    initialNameError ? MEMBER_NAME_ERROR : undefined,
  );
  const [dateError, setDateError] = useState<string | undefined>();
  const [colorError, setColorError] = useState<string | undefined>();
  // No free colour at the opening means the Nest is full.
  const [failure, setFailure] = useState<MemberFailure | null>(
    firstFreeColor(taken) === null ? "full" : null,
  );
  const [colorFocusTick, setColorFocusTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const allTaken: TakenColor[] = [
    ...taken,
    ...justTaken
      .filter((c) => !taken.some((t) => t.color === c))
      .map((c) => ({ color: c })),
  ];

  const showDate = kind === "child";
  const showSpecies = kind === "pet";

  function focusColor() {
    colorRef.current
      ?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')
      ?.focus();
  }

  // After «colour taken in the meantime» the radios have just re-rendered.
  useEffect(() => {
    if (colorFocusTick > 0) focusColor();
  }, [colorFocusTick]);

  async function submit() {
    if (busy.current) return;

    const cleanName = name.trim().replace(/\s+/g, " ");
    const nextNameError = cleanName ? undefined : MEMBER_NAME_ERROR;
    const nextDateError =
      showDate && birthDate && birthDate > toDateFieldValue(new Date())
        ? MEMBER_DATE_ERROR
        : undefined;
    setNameError(nextNameError);
    setDateError(nextDateError);
    setFailure(null);

    if (nextNameError) {
      document.getElementById(nameId)?.focus();
      return;
    }
    if (nextDateError) {
      document.getElementById(`${base}-nascita`)?.focus();
      return;
    }
    if (!color) {
      if (!colorError) setFailure("full");
      focusColor();
      return;
    }

    const values: AddMemberValues = {
      kind,
      name: cleanName,
      color,
      birthDate: showDate && birthDate ? birthDate : null,
      species: showSpecies ? species : null,
    };

    busy.current = true;
    setSaving(true);
    let result: AddMemberResult;
    try {
      result = await onSave(values);
    } catch {
      result = { ok: false, reason: "network" };
    }

    if (result.ok) {
      // Stays «saving» until the sheet has left: no second request.
      onSaved?.(values);
      setLeaving(true);
      return;
    }

    busy.current = false;
    setSaving(false);
    if (result.reason === "color-taken") {
      setJustTaken((list) => [...list, color]);
      setColor(null);
      setColorError(MEMBER_COLOR_TAKEN_ERROR);
      setColorFocusTick((n) => n + 1);
    } else {
      setFailure(result.reason);
    }
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const colorDescribedBy = [colorHelpId, colorError ? colorErrorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <SheetFooter
          onCancel={() => {
            if (!busy.current) setLeaving(true);
          }}
          action={{
            label: it.addMember.save,
            type: "submit",
            form: formId,
            loading: saving,
          }}
        />
      }
      locked={saving}
      closeRequested={leaving}
      data-testid="aggiungi-persona-foglio"
    >
      <form
        id={formId}
        className="modulo-foglio"
        method="post"
        noValidate
        onSubmit={onSubmit}
      >
        {kinds.length > 1 ? (
          <div className="contenitore-selettore">
            <SegmentedControl
              paper
              className="selettore--pista"
              aria-label={MEMBER_KIND_LABEL}
              value={kind}
              onChange={setKind}
              options={MEMBER_KIND_OPTIONS.filter((option) =>
                kinds.includes(option.value),
              )}
            />
          </div>
        ) : null}

        {showSpecies ? (
          <ChipGroup aria-label={it.addMember.speciesLabel}>
            {SPECIES.map((option) => (
              <Chip
                key={option.value}
                icon={option.icon}
                className="chip--compatta"
                pressed={species === option.value}
                onClick={() =>
                  setSpecies((current) =>
                    current === option.value ? null : option.value,
                  )
                }
              >
                {it.addMember.species[option.value]}
              </Chip>
            ))}
          </ChipGroup>
        ) : null}

        <TextField
          id={nameId}
          label={MEMBER_NAME_LABEL}
          maxLength={MEMBER_NAME_MAX_LENGTH}
          autoComplete="off"
          value={name}
          error={nameError}
          onChange={(event) => setName(event.target.value)}
        />

        {showDate ? (
          <DateField
            id={`${base}-nascita`}
            label={MEMBER_BIRTH_LABEL}
            help={MEMBER_BIRTH_HELP}
            max={toDateFieldValue(new Date())}
            clearable
            plain
            value={birthDate}
            error={dateError}
            onChange={(event) => setBirthDate(event.target.value)}
          />
        ) : null}

        <div
          ref={colorRef}
          className={
            colorError
              ? "campo campo--colori-nomi campo--errore"
              : "campo campo--colori-nomi"
          }
        >
          <span className="campo__etichetta">{MEMBER_COLOR_LABEL}</span>
          <ColorChoice
            aria-label={MEMBER_COLOR_LABEL}
            named
            takenName="comma"
            value={color}
            onChange={(next) => {
              setColor(next);
              setColorError(undefined);
            }}
            taken={allTaken}
            invalid={colorError ? true : undefined}
            describedBy={colorDescribedBy}
            idPrefix={`${base}-colore`}
          />
          <p className="campo__aiuto" id={colorHelpId}>
            {MEMBER_COLOR_HELP}
          </p>
          {colorError ? (
            <p className="campo__errore" id={colorErrorId} role="alert">
              <Icon name="triangle-alert" size="s" />
              {colorError}
            </p>
          ) : null}
        </div>

        {failure ? (
          <Alert
            variant="errore"
            icon={failure === "network" ? "wifi-off" : "circle-alert"}
            action={
              failure === "full" ? undefined : (
                <Button
                  variant="link"
                  onClick={() => {
                    // The alert goes away with the new attempt: keep the focus inside the dialog.
                    document
                      .querySelector<HTMLElement>(`[form="${formId}"]`)
                      ?.focus();
                    void submit();
                  }}
                >
                  {it.retry}
                </Button>
              )
            }
          >
            {MEMBER_FAILURE_TEXT[failure]}
          </Alert>
        ) : null}
      </form>
    </Sheet>
  );
}
