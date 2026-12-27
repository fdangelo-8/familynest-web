"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import {
  ColorChoice,
  type ChoosableColor,
  type TakenColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import {
  DateField,
  FieldGroup,
  TextField,
  TimeField,
} from "@/components/ui/Field/Field";
import { FieldShell, useFieldIds } from "@/components/ui/Field/FieldShell";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { useIsDesktop } from "@/components/ui/overlay";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { brandText } from "@/lib/brand";
import { toDateFieldValue } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import {
  MEMBER_COLOR_TAKEN_ERROR,
  MEMBER_DATE_ERROR,
  MEMBER_NAME_ERROR,
  MEMBER_NAME_MAX_LENGTH,
} from "@/lib/member-texts";
import { it } from "./messages/it";
import {
  MAX_TEACHERS,
  nonEmpty,
  timetableField,
  type ChildData,
} from "./model";
import type { ChildProfileValues, RemoveResult, SaveResult } from "./save";

/** Which field gets the focus when the sheet opens. */
export type SheetFocus = "name" | "school" | "sizes";

export type ChildSheetProps = {
  open: boolean;
  /** Runs after the sheet has left (X, Esc, veil, drag, «Annulla» or after saving) */
  onClose: () => void;
  focusOn: SheetFocus;
  data: ChildData;
  /** Saves and reads again; the page decides the Nest and writes */
  onSave: (values: ChildProfileValues) => Promise<SaveResult>;
  /** Takes the child out of the Nest; the page goes to `/nest` when it works */
  onRemove: () => Promise<RemoveResult>;
};

const SCHOOL_MAX = 60;
const CLASS_MAX = 20;
const TEACHER_MAX = 40;
const SIZE_MAX = 10;
const NOTES_MAX = 300;

const DAYS_OPTIONS = [
  { value: "5", title: it.schedule.fiveDays, days: [1, 2, 3, 4, 5] },
  { value: "6", title: it.schedule.sixDays, days: [1, 2, 3, 4, 5, 6] },
] as const;
type DaysChoice = (typeof DAYS_OPTIONS)[number]["value"];

/** Spaces at the ends out and repeated spaces made one, as the database does. */
const normalize = (text: string): string => text.replace(/\s+/g, " ").trim();
const orNull = (text: string): string | null => normalize(text) || null;
/** Notes keep their line breaks: only the ends are trimmed. */
const notesOrNull = (text: string): string | null => text.trim() || null;

type TeacherDraft = {
  key: number;
  /** `null` for a teacher added in the sheet */
  id: string | null;
  name: string;
  subject: string;
  phone: string | null;
};

type FormState = {
  name: string;
  birthDate: string;
  color: ChoosableColor | null;
  schoolName: string;
  schoolClass: string;
  startsAt: string;
  endsAt: string;
  days: DaysChoice;
  teachers: TeacherDraft[];
  clothing: string;
  shoes: string;
  notes: string;
};

/** The values the database gets, from what is written in the form. */
function toValues(
  form: FormState,
  color: ChoosableColor,
  data: ChildData,
): ChildProfileValues {
  const startsAt = form.startsAt || null;
  const endsAt = form.endsAt || null;
  const hasTimetable = startsAt !== null && endsAt !== null;
  const choice = DAYS_OPTIONS.find((option) => option.value === form.days);
  return {
    name: normalize(form.name),
    birthDate: form.birthDate || null,
    color,
    schoolName: orNull(form.schoolName),
    schoolClass: orNull(form.schoolClass),
    startsAt,
    endsAt,
    days: hasTimetable && choice ? [...choice.days] : [],
    schoolNote: hasTimetable ? data.profile.schoolNote : null,
    shoeSize: orNull(form.shoes),
    clothingSize: orNull(form.clothing),
    pajamaSize: data.profile.pajamaSize,
    notes: notesOrNull(form.notes),
    teachers: form.teachers
      .map((teacher) => ({
        id: teacher.id,
        name: normalize(teacher.name),
        subject: orNull(teacher.subject),
        phone: teacher.phone,
      }))
      .filter((teacher) => teacher.name || teacher.subject),
  };
}

function initialForm(data: ChildData): FormState {
  const { profile } = data;
  const sixDays =
    profile.days.length === 6 && profile.days.every((d, i) => d === i + 1);
  return {
    name: data.child.name,
    birthDate: data.child.birthDate ?? "",
    color:
      data.child.color === "insieme"
        ? null
        : (data.child.color as ChoosableColor),
    schoolName: profile.schoolName ?? "",
    schoolClass: profile.schoolClass ?? "",
    startsAt: profile.startsAt ?? "",
    endsAt: profile.endsAt ?? "",
    // Days that are not one of the two choices (written outside the app) show
    // as «Dal lunedì al venerdì».
    days: sixDays ? "6" : "5",
    teachers: data.teachers.map((teacher, index) => ({
      key: index,
      id: teacher.id,
      name: teacher.name,
      subject: teacher.subject ?? "",
      phone: teacher.phone,
    })),
    clothing: profile.clothingSize ?? "",
    shoes: profile.shoeSize ?? "",
    notes: profile.notes ?? "",
  };
}

type FieldError = { key: string; id: string; text: string };

/**
 * Sheet «Modifica <nome>» (phone: tall sheet with «Salva» in the head;
 * computer: window with a fixed foot). Everything is saved in one call and
 * the state starts again from the saved values every time it opens.
 */
export function ChildSheet(props: ChildSheetProps) {
  if (!props.open) return null;
  return <ChildSheetOpen {...props} />;
}

function ChildSheetOpen({
  onClose,
  focusOn,
  data,
  onSave,
  onRemove,
}: ChildSheetProps) {
  const base = useId();
  const desktop = useIsDesktop();
  const colorRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const nextKey = useRef(data.teachers.length);
  const pendingFocus = useRef<(() => void) | null>(null);

  const [initial] = useState(() => initialForm(data));
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Colours found taken while saving (another tab), on top of the others'.
  const [justTaken, setJustTaken] = useState<ChoosableColor[]>([]);
  const [colorError, setColorError] = useState<string | undefined>();
  const [failure, setFailure] = useState<
    "save-network" | "save-server" | "remove-network" | "remove-server" | null
  >(null);
  const [colorFocusTick, setColorFocusTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // The sheet «Orario» is the same dialog with another content (`onBack`).
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [draft, setDraft] = useState<ScheduleValues>({
    startsAt: "",
    endsAt: "",
    days: "5",
  });
  const [scheduleErrors, setScheduleErrors] = useState<{
    starts?: string;
    ends?: string;
  }>({});
  const [confirming, setConfirming] = useState(false);
  const scheduleIds = { starts: `${base}-entra`, ends: `${base}-esce` };

  const ids = {
    name: `${base}-nome`,
    birth: `${base}-nascita`,
    school: `${base}-scuola`,
    classroom: `${base}-classe`,
    clothing: `${base}-vestiti`,
    shoes: `${base}-scarpe`,
    notes: `${base}-note`,
  };
  const teacherId = (key: number, part: "nome" | "materia") =>
    `${base}-m${key}-${part}`;

  const taken: TakenColor[] = [
    ...data.taken,
    ...justTaken
      .filter((color) => !data.taken.some((t) => t.color === color))
      .map((color) => ({ color })),
  ];

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const updateTeacher = (key: number, patch: Partial<TeacherDraft>) =>
    setForm((current) => ({
      ...current,
      teachers: current.teachers.map((teacher) =>
        teacher.key === key ? { ...teacher, ...patch } : teacher,
      ),
    }));

  function focusColor() {
    colorRef.current
      ?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')
      ?.focus();
  }

  function focusAddTeacher() {
    addRef.current?.querySelector<HTMLElement>("button")?.focus();
  }

  // After «colour taken in the meantime» the radios have just re-rendered.
  useEffect(() => {
    if (colorFocusTick > 0) focusColor();
  }, [colorFocusTick]);

  // Focus requested by an action (new teacher, teacher removed), once the
  // new fields are in the page.
  useEffect(() => {
    const run = pendingFocus.current;
    if (run) {
      pendingFocus.current = null;
      run();
    }
  });

  // A notice at the top of the body takes the focus when it appears.
  useEffect(() => {
    if (failure) alertRef.current?.focus();
  }, [failure]);

  function openSchedule() {
    setDraft({
      startsAt: form.startsAt,
      endsAt: form.endsAt,
      days: form.days,
    });
    setScheduleErrors({});
    pendingFocus.current = () =>
      document.getElementById(scheduleIds.starts)?.focus();
    setScheduleOpen(true);
  }

  // Back to the edit sheet, with the focus on «Orario».
  function backToEdit() {
    pendingFocus.current = () =>
      document
        .querySelector<HTMLElement>('[data-testid="figlio-orario"]')
        ?.focus();
    setScheduleOpen(false);
  }

  function applySchedule() {
    const { startsAt, endsAt } = draft;
    const fail = (key: "starts" | "ends", text: string) => {
      setScheduleErrors({ [key]: text });
      document.getElementById(scheduleIds[key])?.focus();
    };
    if (startsAt && !endsAt) return fail("ends", it.errors.exit);
    if (!startsAt && endsAt) return fail("starts", it.errors.entry);
    if (startsAt && endsAt && endsAt <= startsAt) {
      return fail("ends", it.errors.order);
    }
    setForm((current) => ({ ...current, ...draft }));
    backToEdit();
  }

  // «Togli l'orario» empties the fields; «Fatto» then writes the empty value.
  function clearSchedule() {
    setDraft({ startsAt: "", endsAt: "", days: "5" });
    setScheduleErrors({});
  }

  function addTeacher() {
    if (form.teachers.length >= MAX_TEACHERS) return;
    const key = nextKey.current++;
    pendingFocus.current = () =>
      document.getElementById(teacherId(key, "nome"))?.focus();
    setForm((current) => ({
      ...current,
      teachers: [
        ...current.teachers,
        { key, id: null, name: "", subject: "", phone: null },
      ],
    }));
  }

  function removeTeacher(key: number) {
    pendingFocus.current = focusAddTeacher;
    setForm((current) => ({
      ...current,
      teachers: current.teachers.filter((teacher) => teacher.key !== key),
    }));
  }

  /** Errors in the order of the fields on the page. */
  function validate(): FieldError[] {
    const list: FieldError[] = [];
    const add = (key: string, id: string, text: string) =>
      list.push({ key, id, text });

    if (!normalize(form.name)) add("name", ids.name, MEMBER_NAME_ERROR);
    if (form.birthDate && form.birthDate > toDateFieldValue(new Date())) {
      add("birth", ids.birth, MEMBER_DATE_ERROR);
    }
    for (const teacher of form.teachers) {
      if (!normalize(teacher.name) && normalize(teacher.subject)) {
        add(
          `t${teacher.key}`,
          teacherId(teacher.key, "nome"),
          it.errors.teacherName,
        );
      }
    }
    return list;
  }

  async function submit() {
    if (busy.current) return;
    setFailure(null);

    const found = validate();
    setErrors(Object.fromEntries(found.map((e) => [e.key, e.text])));
    const first = found[0];
    if (first) {
      document.getElementById(first.id)?.focus();
      return;
    }
    if (!form.color) {
      focusColor();
      return;
    }

    const values = toValues(form, form.color, data);
    // Nothing changed: the sheet closes, nothing is sent and nothing is said.
    if (
      initial.color &&
      JSON.stringify(values) ===
        JSON.stringify(toValues(initial, initial.color, data))
    ) {
      busy.current = true;
      setLeaving(true);
      return;
    }

    busy.current = true;
    setSaving(true);
    let result: SaveResult;
    try {
      result = await onSave(values);
    } catch {
      result = { ok: false, reason: "network" };
    }

    if (result.ok) {
      // Stays «saving» until the sheet has left: no second request.
      setLeaving(true);
      return;
    }

    busy.current = false;
    setSaving(false);
    if (result.reason === "color-taken") {
      const lost = form.color;
      setJustTaken((list) => [...list, lost]);
      update("color", null);
      setColorError(MEMBER_COLOR_TAKEN_ERROR);
      setColorFocusTick((n) => n + 1);
    } else if (result.reason === "date") {
      setErrors({ birth: MEMBER_DATE_ERROR });
      document.getElementById(ids.birth)?.focus();
    } else {
      setFailure(result.reason === "network" ? "save-network" : "save-server");
    }
  }

  async function remove(): Promise<void> {
    setFailure(null);
    const result = await onRemove().catch((): RemoveResult => ({
      ok: false,
      reason: "network",
    }));
    if (!result.ok) {
      setFailure(
        result.reason === "network" ? "remove-network" : "remove-server",
      );
    }
  }

  const title = t(it.sheet.title, { name: data.child.name });
  const chrome = desktop
    ? {
        footer: (
          <SheetFooter
            cancelLabel={it.sheet.cancel}
            onCancel={() => setLeaving(true)}
            action={{
              label: it.sheet.save,
              loading: saving,
              onClick: () => void submit(),
            }}
          />
        ),
      }
    : {
        action: {
          label: it.sheet.save,
          busy: saving,
          onClick: () => void submit(),
        },
      };

  const colorHelpId = `${base}-colore-aiuto`;
  const colorErrorId = `${base}-colore-errore`;
  const colorDescribedBy = [colorHelpId, colorError ? colorErrorId : null]
    .filter(Boolean)
    .join(" ");
  const teachersLabelId = `${base}-t-maestre`;
  const colorLabelId = `${base}-t-colore`;
  const full = form.teachers.length >= MAX_TEACHERS;
  const scheduleValue = timetableField(form.startsAt, form.endsAt);
  const failureText =
    failure === null
      ? null
      : failure === "save-network"
        ? it.saveFailure.network
        : failure === "save-server"
          ? it.saveFailure.server
          : failure === "remove-network"
            ? t(it.removeFailure.network, { name: data.child.name })
            : t(it.removeFailure.server, { name: data.child.name });

  // «Orario»: the same dialog with another content, a written action and no
  // foot; the X, Esc and the veil go back to the edit sheet.
  if (scheduleOpen) {
    // Same position as the edit sheet below: React keeps the dialog mounted.
    return (
      <>
        <Sheet
          open
          onClose={onClose}
          onBack={backToEdit}
          title={it.schedule.title}
          tall
          layout="finestra"
          data-testid="figlio-orario-foglio"
          action={{ label: it.schedule.done, onClick: applySchedule }}
        >
          <ScheduleBody
            {...draft}
            errors={scheduleErrors}
            ids={scheduleIds}
            onStarts={(value) =>
              setDraft((current) => ({ ...current, startsAt: value }))
            }
            onEnds={(value) =>
              setDraft((current) => ({ ...current, endsAt: value }))
            }
            onDays={(value) =>
              setDraft((current) => ({ ...current, days: value }))
            }
            clear={clearSchedule}
          />
        </Sheet>
      </>
    );
  }

  return (
    <>
      <Sheet
        open
        onClose={onClose}
        title={title}
        tall
        layout="finestra"
        locked={saving}
        closeRequested={leaving}
        data-testid="figlio-foglio"
        {...chrome}
      >
        <div className="modulo-foglio" data-testid="figlio-modulo">
          {failureText ? (
            <Alert
              variant="errore"
              icon={failure?.endsWith("network") ? "wifi-off" : "circle-alert"}
              alertRef={alertRef}
              tabIndex={-1}
            >
              {failureText}
            </Alert>
          ) : null}

          <TextField
            id={ids.name}
            label={it.sheet.name}
            maxLength={MEMBER_NAME_MAX_LENGTH}
            autoComplete="off"
            value={form.name}
            error={errors["name"]}
            data-autofocus={focusOn === "name" ? "" : undefined}
            onChange={(event) => update("name", event.target.value)}
          />

          <div
            ref={colorRef}
            className={colorError ? "campo campo--errore" : "campo"}
          >
            <span className="figlio-etichetta" id={colorLabelId}>
              {it.sheet.color}
            </span>
            <ColorChoice
              aria-label={it.sheet.color}
              alignStart
              named
              takenName="comma"
              value={form.color}
              onChange={(next) => {
                update("color", next);
                setColorError(undefined);
              }}
              taken={taken}
              invalid={colorError ? true : undefined}
              describedBy={colorDescribedBy}
              idPrefix={`${base}-colore`}
            />
            <p className="campo__aiuto" id={colorHelpId}>
              {it.sheet.colorHelp}
            </p>
            {colorError ? (
              <p className="campo__errore" id={colorErrorId} role="alert">
                <Icon name="triangle-alert" size="s" />
                {colorError}
              </p>
            ) : null}
          </div>

          <DateField
            id={ids.birth}
            label={it.sheet.birth}
            max={toDateFieldValue(new Date())}
            clearable
            plain
            value={form.birthDate}
            error={errors["birth"]}
            onChange={(event) => update("birthDate", event.target.value)}
          />

          <FieldGroup>
            <TextField
              id={ids.school}
              label={it.sheet.school}
              maxLength={SCHOOL_MAX}
              autoComplete="off"
              value={form.schoolName}
              data-autofocus={focusOn === "school" ? "" : undefined}
              onChange={(event) => update("schoolName", event.target.value)}
            />
            <FieldGroup columns>
              <TextField
                id={ids.classroom}
                label={it.sheet.classroom}
                maxLength={CLASS_MAX}
                autoComplete="off"
                value={form.schoolClass}
                onChange={(event) => update("schoolClass", event.target.value)}
              />
              <ScheduleButton
                label={it.sheet.timetable}
                value={scheduleValue}
                onOpen={openSchedule}
              />
            </FieldGroup>
          </FieldGroup>

          <div
            className="figlio-maestre"
            role="group"
            aria-labelledby={teachersLabelId}
          >
            <span className="figlio-etichetta" id={teachersLabelId}>
              {it.sheet.teachers}
            </span>
            {form.teachers.map((teacher) => (
              <div key={teacher.key} className="figlio-maestra">
                <FieldGroup columns>
                  <TextField
                    id={teacherId(teacher.key, "nome")}
                    label={it.sheet.teacherName}
                    maxLength={TEACHER_MAX}
                    autoComplete="off"
                    value={teacher.name}
                    error={errors[`t${teacher.key}`]}
                    onChange={(event) =>
                      updateTeacher(teacher.key, { name: event.target.value })
                    }
                  />
                  <TextField
                    id={teacherId(teacher.key, "materia")}
                    label={it.sheet.teacherSubject}
                    maxLength={TEACHER_MAX}
                    autoComplete="off"
                    value={teacher.subject}
                    onChange={(event) =>
                      updateTeacher(teacher.key, {
                        subject: event.target.value,
                      })
                    }
                  />
                </FieldGroup>
                <Button
                  variant="link-secondario"
                  aria-label={
                    nonEmpty(teacher.name)
                      ? `${it.sheet.removeTeacher}, ${normalize(teacher.name)}`
                      : it.sheet.removeTeacher
                  }
                  onClick={() => removeTeacher(teacher.key)}
                >
                  {it.sheet.removeTeacher}
                </Button>
              </div>
            ))}
            {full ? null : (
              <div ref={addRef} className="figlio-aggiungi">
                <List flush>
                  <ListRow
                    add
                    title={it.sheet.addTeacher}
                    onClick={addTeacher}
                  />
                </List>
              </div>
            )}
          </div>

          <FieldGroup columns>
            <TextField
              id={ids.clothing}
              label={it.sheet.clothes}
              maxLength={SIZE_MAX}
              autoComplete="off"
              value={form.clothing}
              data-autofocus={focusOn === "sizes" ? "" : undefined}
              onChange={(event) => update("clothing", event.target.value)}
            />
            <TextField
              id={ids.shoes}
              label={it.sheet.shoes}
              maxLength={SIZE_MAX}
              autoComplete="off"
              value={form.shoes}
              onChange={(event) => update("shoes", event.target.value)}
            />
          </FieldGroup>

          <TextField
            id={ids.notes}
            multiline
            label={it.sheet.notes}
            maxLength={NOTES_MAX}
            help={t(it.sheet.notesHelp, { name: data.child.name })}
            value={form.notes}
            onChange={(event) => update("notes", event.target.value)}
          />

          {data.canRemove ? (
            <div className="figlio-togli">
              <Button
                variant="pericolo"
                aria-haspopup="dialog"
                onClick={() => setConfirming(true)}
              >
                {brandText(it.sheet.remove, { name: data.child.name })}
              </Button>
            </div>
          ) : null}
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        aboveSheet
        title={brandText(it.confirm.title, { name: data.child.name })}
        text={it.confirm.text}
        actions={[
          {
            label: t(it.confirm.action, { name: data.child.name }),
            variant: "pericolo-pieno",
            onClick: remove,
          },
        ]}
      />
    </>
  );
}

/**
 * «Orario» in the sheet: a button with the look of a field (like the date)
 * that opens the sheet of the timetable. Shows `8:30–16:30`, or only the label.
 */
function ScheduleButton({
  label,
  value,
  onOpen,
}: {
  label: string;
  value: string | null;
  onOpen: () => void;
}) {
  const { inputId, helpId, errorId, described } = useFieldIds(
    undefined,
    undefined,
    undefined,
    undefined,
  );
  return (
    <FieldShell {...{ label, inputId, helpId, errorId }} always>
      <button
        type="button"
        id={inputId}
        className="campo__input campo__input--data"
        aria-haspopup="dialog"
        aria-label={value ? `${label}, ${value}` : label}
        onClick={onOpen}
        data-testid="figlio-orario"
        {...described}
      >
        <span className="campo__valore">{value ?? ""}</span>
      </button>
    </FieldShell>
  );
}

type ScheduleValues = { startsAt: string; endsAt: string; days: DaysChoice };

/**
 * Content of the sheet «Orario»: entry, exit and days. It replaces the body of
 * the edit sheet (same dialog, `onBack` goes back). «Fatto» writes the value in
 * the field when it is valid; «Togli l'orario» empties it.
 */
function ScheduleBody({
  startsAt,
  endsAt,
  days,
  errors,
  ids,
  onStarts,
  onEnds,
  onDays,
  clear,
}: ScheduleValues & {
  errors: { starts?: string; ends?: string };
  ids: { starts: string; ends: string };
  onStarts: (value: string) => void;
  onEnds: (value: string) => void;
  onDays: (value: DaysChoice) => void;
  clear: () => void;
}) {
  return (
    <>
      <div className="modulo-foglio" data-testid="figlio-orario-modulo">
        <FieldGroup columns>
          <TimeField
            id={ids.starts}
            label={it.schedule.starts}
            autoComplete="off"
            value={startsAt}
            error={errors.starts}
            onChange={(event) => onStarts(event.target.value)}
          />
          <TimeField
            id={ids.ends}
            label={it.schedule.ends}
            autoComplete="off"
            value={endsAt}
            error={errors.ends}
            onChange={(event) => onEnds(event.target.value)}
          />
        </FieldGroup>
        <ChoiceGroup
          label={it.schedule.days}
          value={days}
          onChange={(next) => onDays(next === "6" ? "6" : "5")}
          options={DAYS_OPTIONS.map(({ value, title }) => ({ value, title }))}
        />
        {startsAt || endsAt ? (
          <div className="figlio-togli">
            <Button variant="link-secondario" onClick={clear}>
              {it.schedule.clear}
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}
