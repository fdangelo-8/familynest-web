"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { notifyListsChanged } from "@/components/aggiungi/coordination";
import { parseDeadline } from "@/components/aggiungi/parse-todo";
import {
  loadPeople,
  type NestPerson,
  type PeopleState,
} from "@/components/aggiungi/people";
import {
  DEFAULT_REMINDERS,
  GONE_TEXT,
  GONE_TITLE,
  LOAD_FAILED_TEXT,
  validateThingDate,
} from "@/components/aggiungi/texts";
import { it as addIt } from "@/components/aggiungi/messages/it";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { EmptyState } from "@/components/ui/EmptyState/EmptyState";
import { DateField, TextField } from "@/components/ui/Field/Field";
import { Icon } from "@/components/ui/Icon/Icon";
import { ValueRow } from "@/components/ui/List/List";
import { RepeatField } from "@/components/ui/RepeatField/RepeatField";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { brandText } from "@/lib/brand";
import { toDayKey } from "@/lib/datetime";
import {
  parseIntervalDays,
  reminderText,
  shortDay,
  toRecurrence,
  toRepeatChoice,
} from "@/lib/deadline-recurrence";
import { formatList, t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { REPEAT_EVERY_N_DAYS, REPEAT_NEVER } from "@/lib/repeat-options";
import {
  createDeadline,
  readDeadline,
  updateDeadline,
  type DeadlineRecord,
  type DeadlineValues,
} from "./data";
import { PickSheet, type Pick } from "./PickSheet";

const text = it.deadlines;
const TITLE_MAX = 80;

type EditState =
  | { status: "loading" }
  | { status: "gone" }
  | { status: "failed" }
  | { status: "ready"; record: DeadlineRecord | null };

type Draft = {
  title: string;
  dueDate: string;
  forMemberId: string | null;
  repeat: string;
  days: string;
  reminders: number[];
  assigneeIds: string[];
  isPrivate: boolean;
};

function emptyDraft(): Draft {
  return {
    title: "",
    dueDate: "",
    forMemberId: null,
    repeat: REPEAT_NEVER,
    days: "",
    reminders: [...DEFAULT_REMINDERS],
    assigneeIds: [],
    isPrivate: false,
  };
}

function draftOf(record: DeadlineRecord): Draft {
  return {
    title: record.title,
    dueDate: record.dueDate,
    forMemberId: record.forMemberId,
    repeat: toRepeatChoice(record.recurrence),
    days: record.intervalDays === null ? "" : String(record.intervalDays),
    reminders: record.reminders,
    assigneeIds: record.assigneeIds,
    isPrivate: record.isPrivate,
  };
}

function sameList<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

/** The names of the people chosen, in the order of the Nest. */
export function chosenPeople(
  people: readonly NestPerson[],
  ids: readonly string[],
): NestPerson[] {
  return people.filter((person) => ids.includes(person.id));
}

export function PeopleAvatars({ people }: { people: readonly NestPerson[] }) {
  return (
    <>
      {people.map((person) => (
        <Avatar
          key={person.id}
          name={person.name}
          color={person.color}
          initials={person.initials}
          nameShown
        />
      ))}
    </>
  );
}

/**
 * «Nuova scadenza» and «Modifica scadenza» (A9, #542): the sheet, with its
 * small sheets for the choices. Saving says it to the lists
 * (`notifyListsChanged`); `onClose` runs when the sheet has left.
 */
export function DeadlineSheet({
  editId = null,
  startText = null,
  onClose,
  onSaved,
  onGone,
}: {
  /** The deadline to change; without it, a new one */
  editId?: string | null;
  /** A phrase left by the search, to start a new one from */
  startText?: string | null;
  onClose: () => void;
  /** Saved: called before the sheet leaves */
  onSaved?: () => void;
  /** It is not there any more: without it the sheet says so itself */
  onGone?: () => void;
}) {
  const { showToast } = useToast();
  const uid = useId();
  const formId = `${uid}-form`;
  const titleId = `${uid}-titolo`;
  const dateId = `${uid}-quando`;
  const daysId = `${uid}-giorni`;

  const [now] = useState(() => new Date());
  const todayKey = toDayKey(now);
  const [draft, setDraft] = useState(emptyDraft);
  const [edit, setEdit] = useState<EditState>(() =>
    editId ? { status: "loading" } : { status: "ready", record: null },
  );
  const [attempt, setAttempt] = useState(0);
  const [peopleState, setPeopleState] = useState<PeopleState>({
    status: "loading",
  });
  const [peopleAttempt, setPeopleAttempt] = useState(0);
  const [picking, setPicking] = useState<Pick | null>(null);
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [daysError, setDaysError] = useState<string | undefined>(undefined);
  // A refused number: «Si ripete» opens, then the focus can go in it.
  const [daysAttempt, setDaysAttempt] = useState(0);
  const focusDaysRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [closeRequested, setCloseRequested] = useState(false);
  const savingRef = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const goneRef = useRef(onGone);
  useEffect(() => {
    goneRef.current = onGone;
  });

  useEffect(() => {
    let alive = true;
    void loadPeople().then((state) => {
      if (!alive) return;
      setPeopleState(state);
      // A phrase from the search: read it with the names of the Nest.
      if (!editId && startText) {
        const read = parseDeadline(
          startText,
          toDayKey(new Date()),
          state.status === "ready" ? state.people : [],
          state.meId,
        );
        setDraft((before) => ({
          ...before,
          title: before.title || read.title.slice(0, TITLE_MAX),
          dueDate: before.dueDate || (read.dueDate ?? ""),
          forMemberId: before.forMemberId ?? read.aboutId,
        }));
      }
    });
    return () => {
      alive = false;
    };
  }, [editId, startText, peopleAttempt]);

  useEffect(() => {
    if (!editId) return;
    let alive = true;
    void readDeadline(editId).then((read) => {
      if (!alive) return;
      if (read.status === "found") {
        setDraft(draftOf(read.record));
        setEdit({ status: "ready", record: read.record });
      } else if (read.status === "gone" && goneRef.current) {
        goneRef.current();
        setCloseRequested(true);
      } else {
        setEdit({ status: read.status });
      }
    });
    return () => {
      alive = false;
    };
  }, [editId, attempt]);

  useEffect(() => {
    if (saveFailed && !saving) alertRef.current?.focus();
  }, [saveFailed, saving]);

  useEffect(() => {
    if (!focusDaysRef.current) return;
    focusDaysRef.current = false;
    const field = document.getElementById(daysId);
    field?.focus();
    // The message is under the box: in a short window the focus alone leaves it
    // below the foot of the sheet.
    const errorId = field?.getAttribute("aria-describedby");
    if (errorId) {
      document.getElementById(errorId)?.scrollIntoView({ block: "nearest" });
    }
  }, [daysAttempt, daysId]);

  const record = edit.status === "ready" ? edit.record : null;
  const people = peopleState.status === "ready" ? peopleState.people : [];
  const meId = peopleState.status === "loading" ? null : peopleState.meId;
  const about = people.find((person) => person.id === draft.forMemberId);
  const chosen = chosenPeople(people, draft.assigneeIds);
  const canChangeVisibility = !record || record.createdById === meId;
  const author = record?.createdById
    ? people.find((person) => person.id === record.createdById)?.name
    : undefined;
  const formShown =
    edit.status === "ready" && (!editId || peopleState.status !== "loading");
  const title = draft.title.replace(/\s+/g, " ").trim();
  const incomplete = title === "" || draft.dueDate === "";

  const change = (values: Partial<Draft>) => {
    setDraft((before) => ({ ...before, ...values }));
    setSaveFailed(false);
  };

  const confirmPick = (pick: Pick) => {
    if (pick.kind === "about") change({ forMemberId: pick.value });
    else if (pick.kind === "reminder") change({ reminders: pick.value });
    else if (pick.kind === "to") change({ assigneeIds: pick.value });
    else change({ isPrivate: pick.value });
    return true;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRef.current || closeRequested || incomplete || !formShown) return;
    const dateProblem = validateThingDate({
      dueDate: draft.dueDate,
      todayKey,
      required: true,
      checkRange: draft.dueDate !== record?.dueDate,
    });
    const intervalDays = parseIntervalDays(draft.days);
    const daysProblem =
      draft.repeat === REPEAT_EVERY_N_DAYS && intervalDays === null
        ? text.daysError
        : undefined;
    setDateError(dateProblem ?? undefined);
    setDaysError(daysProblem);
    if (daysProblem) setDaysAttempt((value) => value + 1);
    if (dateProblem) document.getElementById(dateId)?.focus();
    else if (daysProblem) focusDaysRef.current = true;
    if (dateProblem || daysProblem) return;

    const recurrence = toRecurrence(draft.repeat);
    const values: DeadlineValues = {
      title,
      dueDate: draft.dueDate,
      // «Solo io» has nobody but its author
      assigneeIds: draft.isPrivate
        ? draft.assigneeIds.filter((id) => id === meId)
        : draft.assigneeIds,
      forMemberId: draft.forMemberId,
      isPrivate: draft.isPrivate,
      reminders: draft.reminders,
      recurrence,
      intervalDays: recurrence === "every_n_days" ? intervalDays : null,
      note: record?.note ?? null,
    };
    if (
      record &&
      values.title === record.title &&
      values.dueDate === record.dueDate &&
      values.forMemberId === record.forMemberId &&
      values.isPrivate === record.isPrivate &&
      values.recurrence === record.recurrence &&
      values.intervalDays === record.intervalDays &&
      sameList(values.reminders, record.reminders) &&
      sameList(values.assigneeIds, record.assigneeIds)
    ) {
      onSaved?.();
      setCloseRequested(true);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    const result = record
      ? await updateDeadline(record.id, values)
      : await createDeadline(values);
    savingRef.current = false;
    setSaving(false);
    if (result === "failed") {
      setSaveFailed(true);
      return;
    }
    notifyListsChanged("deadlines");
    if (result === "gone") {
      if (onGone) {
        onGone();
        setCloseRequested(true);
      } else {
        setEdit({ status: "gone" });
      }
      return;
    }
    onSaved?.();
    showToast({
      text: record
        ? text.toastSaved
        : t(text.toastAdded, {
            title: values.title,
            day: shortDay(values.dueDate, now),
          }),
    });
    setCloseRequested(true);
  };

  let body;
  if (edit.status === "gone") {
    body = (
      <EmptyState
        icon="alarm-clock"
        title={GONE_TITLE}
        text={GONE_TEXT}
        actions={
          <Button
            variant="secondary"
            full
            onClick={() => setCloseRequested(true)}
          >
            {addIt.things.close}
          </Button>
        }
      />
    );
  } else if (edit.status === "failed") {
    body = (
      <Alert
        variant="errore"
        action={
          <Button
            variant="link"
            onClick={() => {
              setEdit({ status: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            {it.retry}
          </Button>
        }
      >
        {LOAD_FAILED_TEXT}
      </Alert>
    );
  } else if (!formShown) {
    body = (
      <SkeletonGroup>
        <Skeleton shape="riga" />
        <Skeleton shape="riga" />
        <Skeleton shape="testo-corto" />
      </SkeletonGroup>
    );
  } else {
    body = (
      <form
        id={formId}
        className="modulo-scadenza"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        {saveFailed ? (
          <Alert variant="errore" alertRef={alertRef} tabIndex={-1}>
            {text.saveFailed}
          </Alert>
        ) : null}
        {peopleState.status === "error" ? (
          <Alert
            variant="errore"
            action={
              <Button
                variant="link"
                onClick={() => {
                  setPeopleState({ status: "loading" });
                  setPeopleAttempt((value) => value + 1);
                }}
              >
                {it.retry}
              </Button>
            }
          >
            {brandText(addIt.things.peopleFailed)}
          </Alert>
        ) : null}
        <TextField
          id={titleId}
          className="campo--segnaposto"
          label={text.fieldWhat}
          value={draft.title}
          maxLength={TITLE_MAX}
          autoComplete="off"
          readOnly={saving}
          onChange={(event) => change({ title: event.target.value })}
        />
        <DateField
          id={dateId}
          label={text.fieldWhen}
          emptyAsPlaceholder
          value={draft.dueDate}
          readOnly={saving}
          error={dateError}
          onChange={(event) => {
            change({ dueDate: event.target.value });
            setDateError(undefined);
          }}
        />
        <ul className="modulo-scadenza__righe">
          <ValueRow
            label={text.rowAbout}
            value={about?.name ?? text.aboutHome}
            leading={about ? <PeopleAvatars people={[about]} /> : undefined}
            action="change"
            popup
            onEdit={() =>
              setPicking({ kind: "about", value: draft.forMemberId })
            }
          />
        </ul>
        <RepeatField
          variant="aperta"
          kind="deadline"
          value={draft.repeat}
          onChange={(repeat) => {
            change({ repeat });
            setDaysError(undefined);
          }}
          days={draft.days}
          onDaysChange={(days) => {
            change({ days });
            setDaysError(undefined);
          }}
          daysError={daysError}
          errorAttempt={daysAttempt}
          daysId={daysId}
          disabled={saving}
        />
        <ul className="modulo-scadenza__righe">
          <ValueRow
            label={text.rowReminder}
            value={reminderText(draft.reminders)}
            action="change"
            popup
            onEdit={() =>
              setPicking({ kind: "reminder", value: draft.reminders })
            }
          />
          {draft.isPrivate ? (
            <ValueRow label={text.rowTo} value={text.toMe} />
          ) : (
            <ValueRow
              label={text.rowTo}
              value={
                chosen.length > 0
                  ? formatList(chosen.map((person) => person.name))
                  : text.toAll
              }
              leading={
                chosen.length > 0 ? (
                  <PeopleAvatars people={chosen} />
                ) : undefined
              }
              action="change"
              popup
              onEdit={() =>
                setPicking({ kind: "to", value: draft.assigneeIds })
              }
            />
          )}
          <SeesRow
            isPrivate={draft.isPrivate}
            canChange={canChangeVisibility}
            help={
              canChangeVisibility
                ? undefined
                : author
                  ? t(text.lockedBy, { name: author })
                  : brandText(text.lockedGone)
            }
            onEdit={() => setPicking({ kind: "sees", value: draft.isPrivate })}
          />
        </ul>
      </form>
    );
  }

  return (
    <>
      <Sheet
        open
        layout="finestra"
        className="foglio--scadenza"
        title={editId ? text.sheetTitleEdit : text.sheetTitleNew}
        locked={saving}
        closeRequested={closeRequested}
        onClose={onClose}
        footer={
          edit.status === "gone" ? undefined : (
            <SheetFooter
              onCancel={() => setCloseRequested(true)}
              action={{
                label: editId ? text.save : text.add,
                type: "submit",
                form: formId,
                loading: saving,
                disabled: incomplete || !formShown,
              }}
            />
          )
        }
        data-testid="scadenza-foglio"
      >
        {body}
      </Sheet>
      {picking ? (
        <PickSheet
          initial={picking}
          people={people}
          actionLabel={text.done}
          onConfirm={confirmPick}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </>
  );
}

/** «Chi lo vede»: only its author changes it. */
function SeesRow({
  isPrivate,
  canChange,
  help,
  onEdit,
}: {
  isPrivate: boolean;
  canChange: boolean;
  help?: string;
  onEdit: () => void;
}) {
  const shared = {
    label: text.rowSees,
    value: isPrivate ? text.seesMe : text.seesAll,
    trailing: isPrivate ? <Icon name="lock" size="s" /> : undefined,
    help,
  };
  return canChange ? (
    <ValueRow {...shared} action="change" popup onEdit={onEdit} />
  ) : (
    <ValueRow {...shared} />
  );
}
