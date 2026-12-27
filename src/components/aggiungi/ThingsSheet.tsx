"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { brandText } from "../../lib/brand";
import { toDayKey } from "../../lib/datetime";
import { formatList, plural, t } from "../../lib/i18n";
import { createClient } from "../../lib/supabase/client";
import { nameKey } from "../casa-spesa/model";
import { readDeadline } from "../casa-scadenze/data";
import { useIsDesktop } from "../ui/overlay";
import { Alert } from "../ui/Alert/Alert";
import { Avatar } from "../ui/Avatar/Avatar";
import { Button } from "../ui/Button/Button";
import { Chip } from "../ui/Chip/Chip";
import { ConfirmDialog } from "../ui/ConfirmDialog/ConfirmDialog";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/EmptyState/EmptyState";
import { DateField, TextField } from "../ui/Field/Field";
import { Icon } from "../ui/Icon/Icon";
import { SegmentedControl } from "../ui/SegmentedControl/SegmentedControl";
import { Sheet } from "../ui/Sheet/Sheet";
import { Skeleton, SkeletonGroup } from "../ui/Skeleton/Skeleton";
import { useToast } from "../ui/Toast/ToastProvider";
import {
  focusAfterSheet,
  notifyListsChanged,
  readOpener,
  waitListsRefreshed,
  type ListKind,
} from "./coordination";
import { it } from "./messages/it";
import {
  loadPeople,
  type LoadedPeople,
  type NestPerson,
  type PeopleState,
} from "./people";
import { parseShopping } from "./parse-list";
import { parseTodo } from "./parse-todo";
import {
  createTodo,
  deleteShoppingItem,
  deleteTodo,
  findShoppingDuplicate,
  looksLikeId,
  readShoppingItem,
  readTodo,
  readToTake,
  saveShopping,
  undoShopping,
  updateShoppingItem,
  updateTodo,
  type ShoppingRecord,
  type ShoppingValues,
  type ShoppingWriteResult,
  type TodoRecord,
  type TodoValues,
  type WriteResult,
} from "./save";
import {
  DELETE_FAILED_TEXT,
  GONE_ALERT_TEXT,
  GONE_TEXT,
  GONE_TITLE,
  LOAD_FAILED_TEXT,
  SAVE_FAILED_THING_TEXT,
  UNDO_EDIT_FAILED_TEXT,
  UNDO_EDIT_GONE_TEXT,
  UNDO_SHOPPING_FAILED_TEXT,
  UNDO_TODO_FAILED_TEXT,
  deleteConsequence,
  placeholderOf,
  shoppingDuplicateText,
  shoppingSubmitLabel,
  thingsCount,
  todoSubmitLabel,
  validateShopping,
  validateShoppingEdit,
  validateThingDate,
  validateTodo,
} from "./texts";
import {
  RemovableLabel,
  ShoppingPreview,
  VisibilityGroup,
  WhoManyGroup,
} from "./ThingBlocks";

const text = it.things;

type EditKind = "da-fare" | "spesa";
/** What this sheet adds: events (A2, #535) and deadlines (A9, #542) have theirs */
type ThingType = EditKind;

type EditState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "gone" }
  | { status: "ready"; kind: "da-fare"; record: TodoRecord }
  | { status: "ready"; kind: "spesa"; record: ShoppingRecord };

type ToTakeState =
  | { status: "idle" | "loading" | "failed" }
  | { status: "ready"; keys: Set<string> };

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

/**
 * The footer of the sheet is fixed (it sticks over the body), so the alert of
 * a failed save at the end of the body can be out of sight or under the
 * footer: when it appears it is scrolled to the middle of the body.
 */
function showSaveAlert(element: HTMLDivElement | null): void {
  element?.scrollIntoView({ block: "center" });
}

/** Moves the focus to a field of the sheet by its id (a group takes it on its pressed voice). */
function focusById(id: string): void {
  const element = document.getElementById(id);
  if (!element) return;
  if (element.getAttribute("role") === "group") {
    (
      element.querySelector<HTMLElement>('button[aria-pressed="true"]') ??
      element.querySelector<HTMLElement>("button:not(:disabled)")
    )?.focus();
    return;
  }
  element.focus();
}

/**
 * The Add sheet for Spesa and Da fare, and the edit of one of them
 * (issues #22 and #333). The events are in `EventSheet` since A2 (#535), the
 * deadlines in `DeadlineSheet` since A9 (#542): «Scadenza» hands over to it.
 * - Opened from inside the app (intercepted route): closing goes back to the
 *   page below.
 * - Opened directly (typed address, reload, link): nothing to go back to, so
 *   closing loads `/oggi` as a normal page.
 * Everything typed is read in the browser; only what is saved travels.
 */
export function ThingsSheet({
  direct = false,
  initialType = null,
  startText = null,
  editId = null,
  editKind = null,
  onDeadline,
}: {
  /** «Scadenza» chosen, or an id that may be a deadline: its sheet takes over */
  onDeadline: (next: { editId: string | null; text: string | null }) => void;
  direct?: boolean;
  /** Type chosen by the address (`?tipo=`), as if the user had tapped it */
  initialType?: ThingType | null;
  /** Text left by the search, to start from */
  startText?: string | null;
  /** Id of the thing to edit (`?modifica=`) */
  editId?: string | null;
  /** Which kind the address says; without it both are tried */
  editKind?: EditKind | null;
}) {
  const router = useRouter();
  const desktop = useIsDesktop();
  const { showToast } = useToast();
  const isEdit = editId !== null;

  const uid = useId();
  const prefix = desktop ? "d" : "m";
  const formId = `${uid}-form`;
  const fieldId = `${prefix}-${uid}-frase`;
  const errorId = `${prefix}-${uid}-frase-errore`;
  const quantityId = `${prefix}-${uid}-quantita`;
  const fieldsPrefix = `${prefix}-${uid}-campo`;
  const dateId = `${fieldsPrefix}-data`;
  const visibilityId = `${fieldsPrefix}-vede`;

  const [open, setOpen] = useState(true);
  const [closeRequested, setCloseRequested] = useState(false);
  const [phrase, setPhrase] = useState(startText ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [goneAlert, setGoneAlert] = useState(false);
  const [todayKey] = useState(() => toDayKey(new Date()));
  const [peopleState, setPeopleState] = useState<PeopleState>({
    status: "loading",
  });
  const [attempt, setAttempt] = useState(0);

  const [type, setType] = useState<ThingType>(
    isEdit ? "da-fare" : (initialType ?? "da-fare"),
  );
  const [toTake, setToTake] = useState<ToTakeState>({ status: "idle" });
  // undefined = follows the text; a list (even empty) = chosen by hand
  const [assigneeManual, setAssigneeManual] = useState<string[] | undefined>(
    undefined,
  );
  // undefined = follows the text; a day or "" = chosen by hand («Data»)
  const [dateManual, setDateManual] = useState<string | undefined>(undefined);
  const [dateError, setDateError] = useState<string | undefined>(undefined);
  const [isPrivate, setIsPrivate] = useState(false);
  const [forRemoved, setForRemoved] = useState(false);
  const [edit, setEdit] = useState<EditState | null>(
    isEdit ? { status: "loading" } : null,
  );
  const [editAttempt, setEditAttempt] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Edit of a thing of Spesa: the quantity, its error, and the people chosen by
  // hand (null = the saved ones)
  const [quantity, setQuantity] = useState("");
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [shoppingWho, setShoppingWho] = useState<string[] | null>(null);
  const [opener] = useState(() => (editId ? readOpener(editId) : null));

  const savingRef = useRef(false);
  const savedRef = useRef(false);
  const peopleLoad = useRef<Promise<LoadedPeople> | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const typeRef = useRef(type);
  const phraseRef = useRef(phrase);
  const toTakeLoad = useRef<Promise<void> | null>(null);
  // After «Togli Per …» the focus moves on to the voice chosen in «Chi lo vede»
  const pendingFocus = useRef(false);

  function updateType(next: ThingType) {
    typeRef.current = next;
    setType(next);
  }

  // The people of the Nest, to recognize their names.
  useEffect(() => {
    let alive = true;
    const load = loadPeople();
    peopleLoad.current = load;
    void load.then((state) => {
      if (alive) setPeopleState(state);
    });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const people = useMemo<NestPerson[]>(
    () => (peopleState.status === "ready" ? peopleState.people : []),
    [peopleState],
  );
  const meId = peopleState.status === "loading" ? null : peopleState.meId;

  // The thing to edit, read by its id.
  useEffect(() => {
    if (!editId) return;
    let alive = true;
    void (async () => {
      let next: EditState = { status: "gone" };
      if (looksLikeId(editId)) {
        const supabase = createClient();
        const kind: EditKind = editKind ?? "da-fare";
        if (kind === "spesa") {
          const read = await readShoppingItem(supabase, editId);
          if (read.status === "found") {
            next = { status: "ready", kind, record: read.record };
          } else if (read.status === "failed") next = { status: "failed" };
        } else {
          const read = await readTodo(supabase, editId);
          if (read.status === "found") {
            next = { status: "ready", kind, record: read.record };
          } else if (read.status === "failed") next = { status: "failed" };
        }
      }
      // Without a kind in the address it can be a deadline: its sheet takes
      // over. Neither one: «non c'è più» here.
      if (next.status === "gone" && !editKind && looksLikeId(editId)) {
        const read = await readDeadline(editId);
        if (!alive) return;
        if (read.status === "found") {
          onDeadline({ editId, text: null });
          return;
        }
        if (read.status === "failed") next = { status: "failed" };
      }
      if (!alive) return;
      if (next.status === "ready" && next.kind === "spesa") {
        phraseRef.current = next.record.name;
        setPhrase(next.record.name);
        setQuantity(next.record.quantity ?? "");
        updateType("spesa");
      } else if (next.status === "ready") {
        phraseRef.current = next.record.title;
        setPhrase(next.record.title);
        updateType(next.kind);
        setIsPrivate(next.record.isPrivate);
      }
      setEdit(next);
    })();
    return () => {
      alive = false;
    };
  }, [editId, editKind, editAttempt, onDeadline]);

  // The things still to take, read when the type Spesa is first shown.
  function loadToTake() {
    const load = readToTake(createClient()).then((result) => {
      setToTake(
        result ? { status: "ready", keys: result.keys } : { status: "failed" },
      );
    });
    toTakeLoad.current = load;
    return load;
  }
  useEffect(() => {
    if (type !== "spesa" || isEdit || toTakeLoad.current) return;
    void loadToTake();
  }, [type, isEdit]);

  const editReady = edit && edit.status === "ready" ? edit : null;
  const shoppingEdit = editReady?.kind === "spesa" ? editReady : null;
  const thingEdit = editReady && editReady.kind !== "spesa" ? editReady : null;
  const record = thingEdit ? thingEdit.record : null;
  const formShown =
    !isEdit || (editReady !== null && peopleState.status !== "loading");
  const empty = phrase.trim() === "";

  // ----- Spesa
  const shoppingEntries = useMemo(
    () => (type === "spesa" && !isEdit ? parseShopping(phrase) : []),
    [type, isEdit, phrase],
  );
  const shoppingRows = shoppingEntries.map((entry) => ({
    ...entry,
    inList: toTake.status === "ready" && toTake.keys.has(nameKey(entry.name)),
  }));
  const freshEntries = shoppingRows.filter((row) => !row.inList);

  // ----- Da fare
  const common = useMemo(
    () =>
      type === "da-fare" ? parseTodo(phrase, todayKey, people, meId) : null,
    [type, phrase, todayKey, people, meId],
  );
  // In edit the text counts only once it has been changed
  const useParsed = !record || phrase !== record.title;
  const thingTitle = !common ? "" : useParsed ? common.title : record.title;
  // «Data»: chosen by hand, otherwise the phrase, otherwise the saved one ("" = none)
  const phraseDate = useParsed && common ? common.dueDate : null;
  const dueDate = dateManual ?? phraseDate ?? record?.dueDate ?? "";
  const baseFor = record && !forRemoved ? record.forId : null;
  const forId = (useParsed && common ? common.forId : null) ?? baseFor;
  // «Chi se ne occupa»: chosen by hand, otherwise «<Nome> deve», otherwise the
  // saved ones
  const assigneeAuto: string[] =
    useParsed && common?.assigneeWritten
      ? common.assigneeId
        ? [common.assigneeId]
        : []
      : record
        ? record.assigneeIds
        : [];
  const assigneeIds = assigneeManual ?? assigneeAuto;
  const isAuthor = !record || (meId !== null && record.createdById === meId);

  const whoList = useMemo(() => {
    const adults = people.filter((p) => p.kind !== "pet");
    const me = adults.find((p) => p.id === meId);
    return [...(me ? [me] : []), ...adults.filter((p) => p.id !== meId)];
  }, [people, meId]);
  // Spesa, edit: the people saved (only those still in the Nest, once known)
  // and the ones shown now.
  const savedWho = useMemo(() => {
    if (!shoppingEdit) return [];
    const saved = shoppingEdit.record.assigneeIds;
    return peopleState.status === "ready"
      ? saved.filter((id) => whoList.some((person) => person.id === id))
      : saved;
  }, [shoppingEdit, peopleState.status, whoList]);
  const whoIds = shoppingWho ?? savedWho;

  function toggleShoppingWho(id: string) {
    if (savingRef.current) return;
    setShoppingWho((current) => {
      const base = current ?? savedWho;
      return base.includes(id)
        ? base.filter((value) => value !== id)
        : [...base, id];
    });
  }

  const personOf = (id: string | null) =>
    id ? people.find((p) => p.id === id) : undefined;
  const forPerson = personOf(forId);
  // The people of «Dai a …»: the others, not the author, in the order of the group
  const otherNames = whoList
    .filter((p) => p.id !== meId && assigneeIds.includes(p.id))
    .map((p) => p.name);

  /** What a phrase says for «Chi» and «Data» of the type shown now (#333, R3). */
  function recognize(value: string): { assignee: string; date: string } {
    const lead = parseTodo(value, todayKey, people, meId);
    return {
      assignee: lead.assigneeWritten ? (lead.assigneeId ?? "me") : "none",
      date: lead.dueDate ?? "",
    };
  }

  /**
   * A new type: every choice made by hand is forgotten (#333, R5). Changing
   * the type never saves.
   */
  function changeTypeTo(next: ThingType) {
    if (next === typeRef.current) return;
    updateType(next);
    setAssigneeManual(undefined);
    setShoppingWho(null);
    setIsPrivate(false);
    setDateError(undefined);
    setDateManual(undefined);
  }

  function changePhrase(value: string) {
    const before = phraseRef.current;
    const next = value.replace(/\r\n|\r|\n/g, " ");
    phraseRef.current = next;
    setPhrase(next);
    setError(null);
    setDateError(undefined);
    setSaveFailed(false);
    setGoneAlert(false);

    // A field goes back to the phrase when what the phrase says for it changes:
    // «Laura deve …» written anew wins over an earlier tap on a person, a new
    // day over a day chosen by hand. Other words touch nothing.
    const was = recognize(before);
    const now = recognize(next);
    if (was.assignee !== now.assignee) {
      setAssigneeManual(undefined);
      const lead = parseTodo(next, todayKey, people, meId);
      if (
        isPrivate &&
        lead.assigneeWritten &&
        lead.assigneeId !== null &&
        lead.assigneeId !== meId
      ) {
        setIsPrivate(false);
      }
    }
    if (was.date !== now.date) setDateManual(undefined);
  }

  function pickType(next: ThingType | "scadenza") {
    if (savingRef.current) return;
    if (next === "scadenza") {
      onDeadline({ editId: null, text: phrase.trim() || null });
      return;
    }
    changeTypeTo(next);
    setError(null);
  }

  function toggleAssignee(id: string) {
    if (savingRef.current) return;
    const next = assigneeIds.includes(id)
      ? assigneeIds.filter((value) => value !== id)
      : [...assigneeIds, id];
    setAssigneeManual(next);
    // «Lo vedo solo io» has nobody but the author
    if (isPrivate && next.some((value) => value !== meId)) setIsPrivate(false);
  }

  function changeVisibility(nowPrivate: boolean) {
    if (savingRef.current) return;
    setIsPrivate(nowPrivate);
    if (nowPrivate && assigneeIds.some((value) => value !== meId)) {
      setAssigneeManual(meId ? [meId] : []);
    }
  }

  function changeDate(value: string) {
    if (savingRef.current) return;
    setDateManual(value);
    setDateError(undefined);
    setSaveFailed(false);
  }

  function removeFor() {
    pendingFocus.current = true;
    setForRemoved(true);
  }

  // After «Togli Per …» the focus moves on to the voice chosen in «Chi lo
  // vede» (nothing is read aloud).
  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    const root = document.querySelector('[data-testid="aggiungi-foglio"]');
    const order = [
      '[data-testid="aggiungi-visibilita"] button[aria-pressed="true"]:not(:disabled)',
      "textarea",
    ];
    for (const selector of order) {
      const target = root?.querySelector<HTMLElement>(selector);
      if (target) {
        target.focus();
        return;
      }
    }
  });

  // Edit, or text handed over by another page: the field takes the focus
  // with the cursor at the end.
  const hasStartText = startText !== null;
  useEffect(() => {
    if ((!isEdit && !hasStartText) || !formShown) return;
    const field = fieldRef.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, [isEdit, hasStartText, formShown]);

  // Edit: the thing is gone, «Chiudi» takes the focus.
  const goneOnOpen = edit?.status === "gone";
  useEffect(() => {
    if (!goneOnOpen) return;
    document
      .querySelector<HTMLElement>('[data-testid="aggiungi-gone-chiudi"]')
      ?.focus();
  }, [goneOnOpen]);

  function fail(problem: string) {
    setError(problem);
    fieldRef.current?.focus();
  }

  /** Errors under the phrase and under «Data»; the focus goes to the first wrong one. */
  function failFields(title: string | null, date: string | undefined) {
    setError(title);
    setDateError(date);
    if (title) fieldRef.current?.focus();
    else if (date) focusById(dateId);
  }

  function finishSaved() {
    savedRef.current = true;
    setCloseRequested(true);
  }

  function undoFailed(message: string) {
    showToast({ text: message, icon: null });
  }

  function saveStopped() {
    savingRef.current = false;
    setSaving(false);
    setSaveFailed(true);
  }

  // ----- Save: Spesa
  async function submitShopping() {
    const problem = validateShopping(shoppingEntries);
    if (problem) {
      fail(problem);
      return;
    }
    if (freshEntries.length === 0) return;

    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    const supabase = createClient();
    const result = await saveShopping(
      supabase,
      freshEntries.map(({ name, quantity: amount }) => ({
        name,
        quantity: amount,
      })),
      whoIds,
    );
    if (result.status === "failed") {
      void loadToTake();
      saveStopped();
      return;
    }
    if (result.saved === 0) {
      // Everything was added by someone else in the meantime.
      void loadToTake();
      savingRef.current = false;
      setSaving(false);
      return;
    }
    notifyListsChanged("shopping");
    showToast({
      lead: thingsCount(result.saved),
      text: plural(
        { one: text.toastShoppingOne, other: text.toastShoppingMany },
        result.saved,
      ),
      onUndo: () => {
        void (async () => {
          const done = await undoShopping(supabase, result.ids);
          if (done) notifyListsChanged("shopping");
          else undoFailed(UNDO_SHOPPING_FAILED_TEXT);
        })();
      },
    });
    finishSaved();
  }

  /** The values the form holds now, for a Da fare. */
  function currentValues(): TodoValues {
    // «Lo vedo solo io» has nobody but the author
    const privateNow =
      isPrivate && assigneeIds.every((value) => value === meId);
    return {
      title: thingTitle,
      dueDate: dueDate === "" ? null : dueDate,
      assigneeIds,
      forId,
      isPrivate: privateNow,
    };
  }

  /** The values of a new Da fare, read from the phrase with these people. */
  function newValues(
    list: readonly NestPerson[],
    me: string | null,
  ): TodoValues {
    const read = parseTodo(phrase, todayKey, list, me);
    const auto: string[] =
      read.assigneeWritten && read.assigneeId ? [read.assigneeId] : [];
    const chosen = assigneeManual ?? auto;
    return {
      title: read.title,
      dueDate: (dateManual ?? read.dueDate ?? "") || null,
      assigneeIds: chosen,
      forId: read.forId,
      isPrivate: isPrivate && chosen.every((value) => value === me),
    };
  }

  // ----- Save: Da fare, new
  async function submitThing() {
    const supabase = createClient();
    let authorId = meId;
    let list: readonly NestPerson[] = people;
    if (peopleState.status === "loading" && peopleLoad.current) {
      // Names written before the people were read would be lost: wait for them.
      savingRef.current = true;
      setSaving(true);
      const loaded = await peopleLoad.current;
      authorId = loaded.meId;
      if (loaded.status === "ready") list = loaded.people;
    }
    const values = newValues(list, authorId);
    const problem = validateTodo(values.title);
    const dateProblem = validateThingDate({
      dueDate: values.dueDate,
      todayKey,
      required: false,
      checkRange: true,
    });
    if (problem || dateProblem) {
      savingRef.current = false;
      setSaving(false);
      failFields(problem, dateProblem ?? undefined);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    // The people other than the author, in the order of the group
    const others = list
      .filter((person) => person.id !== authorId)
      .filter((person) => values.assigneeIds.includes(person.id))
      .map((person) => person.name);

    const created = await createTodo(supabase, values);
    if (created.status === "failed") {
      saveStopped();
      return;
    }
    notifyListsChanged("todos");
    const createdId = created.id;
    const onUndo = () => {
      void (async () => {
        const result = await deleteTodo(supabase, createdId);
        if (result === "ok") notifyListsChanged("todos");
        else undoFailed(UNDO_TODO_FAILED_TEXT);
      })();
    };
    showToast(
      others.length > 0
        ? {
            text: text.toastGiven,
            emphasis: formatList(others),
            after: `: ${values.title}.`,
            onUndo,
          }
        : {
            text: text.toastTodo,
            emphasis: values.title,
            after: ".",
            onUndo,
          },
    );
    finishSaved();
  }

  // ----- Save: edit
  async function writeThing(
    id: string,
    values: TodoValues,
  ): Promise<WriteResult> {
    return updateTodo(createClient(), id, values);
  }

  // ----- Save: edit of a thing of Spesa
  async function submitShoppingEdit() {
    if (!shoppingEdit) return;
    const original = shoppingEdit.record;
    const name = phrase.replace(/\s+/g, " ").trim();
    const wanted = quantity.replace(/\s+/g, " ").trim();
    const problems = validateShoppingEdit(name, wanted);
    setQuantityError(problems.quantity);
    if (problems.name || problems.quantity) {
      if (problems.name) fail(problems.name);
      else {
        setError(null);
        document.getElementById(quantityId)?.focus();
      }
      return;
    }

    const before: ShoppingValues = {
      name: original.name,
      quantity: original.quantity,
      assigneeIds: savedWho,
    };
    const values: ShoppingValues = {
      name,
      quantity: wanted === "" ? null : wanted,
      assigneeIds: whoIds,
    };
    if (
      values.name === before.name &&
      values.quantity === before.quantity &&
      sameIds(values.assigneeIds, before.assigneeIds)
    ) {
      finishSaved();
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    setGoneAlert(false);
    const supabase = createClient();
    // The same name as ANOTHER thing still to buy: said before writing (the
    // database says it too, for a thing added in the meantime).
    const other =
      name === original.name
        ? null
        : await findShoppingDuplicate(supabase, original.id, name);
    const result: ShoppingWriteResult =
      typeof other === "string"
        ? { duplicate: other }
        : await updateShoppingItem(supabase, original.id, values);
    if (result === "gone") {
      savingRef.current = false;
      setSaving(false);
      setGoneAlert(true);
      return;
    }
    if (result === "failed") {
      saveStopped();
      return;
    }
    if (typeof result === "object") {
      savingRef.current = false;
      setSaving(false);
      fail(shoppingDuplicateText(result.duplicate));
      return;
    }

    notifyListsChanged("shopping");
    const focusTargets = opener ? [opener.primary, ...opener.fallbacks] : [];
    if (focusTargets.length > 0) {
      focusAfterSheet(waitListsRefreshed("shopping"), focusTargets);
    }
    showToast({
      text: text.toastSaved,
      onUndo: () => {
        const hadFocus =
          document.activeElement?.classList.contains("toast__azione");
        void (async () => {
          const refreshed = waitListsRefreshed("shopping");
          const undone = await updateShoppingItem(
            supabase,
            original.id,
            before,
          );
          if (undone === "ok") {
            notifyListsChanged("shopping");
            if (hadFocus && focusTargets.length > 0) {
              focusAfterSheet(refreshed, focusTargets);
            }
          } else if (undone === "gone") {
            undoFailed(UNDO_EDIT_GONE_TEXT);
          } else {
            undoFailed(UNDO_EDIT_FAILED_TEXT);
          }
        })();
      },
    });
    finishSaved();
  }

  async function submitEdit() {
    if (shoppingEdit) {
      await submitShoppingEdit();
      return;
    }
    if (!thingEdit) return;
    const original = thingEdit.record;
    const values = currentValues();
    const problem = validateTodo(values.title);
    const dateProblem = validateThingDate({
      dueDate: values.dueDate,
      todayKey,
      required: false,
      checkRange: values.dueDate !== original.dueDate,
    });
    if (problem || dateProblem) {
      failFields(problem, dateProblem ?? undefined);
      return;
    }

    const before: TodoValues = {
      title: original.title,
      dueDate: original.dueDate,
      assigneeIds: original.assigneeIds,
      forId: original.forId,
      isPrivate: original.isPrivate,
    };
    const unchanged =
      values.title === before.title &&
      values.dueDate === before.dueDate &&
      sameIds(values.assigneeIds, before.assigneeIds) &&
      values.forId === before.forId &&
      values.isPrivate === before.isPrivate;
    if (unchanged) {
      finishSaved();
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveFailed(false);
    setGoneAlert(false);
    const result = await writeThing(original.id, values);
    if (result === "gone") {
      savingRef.current = false;
      setSaving(false);
      setGoneAlert(true);
      return;
    }
    if (result === "failed") {
      saveStopped();
      return;
    }

    const list: ListKind = "todos";
    notifyListsChanged(list);
    const focusTargets = opener ? [opener.primary, ...opener.fallbacks] : [];
    if (focusTargets.length > 0) {
      focusAfterSheet(waitListsRefreshed(list), focusTargets);
    }
    showToast({
      text: text.toastSaved,
      onUndo: () => {
        const hadFocus =
          document.activeElement?.classList.contains("toast__azione");
        void (async () => {
          const refreshed = waitListsRefreshed(list);
          const undone = await writeThing(original.id, before);
          if (undone === "ok") {
            notifyListsChanged(list);
            if (hadFocus && focusTargets.length > 0) {
              focusAfterSheet(refreshed, focusTargets);
            }
          } else if (undone === "gone") {
            undoFailed(UNDO_EDIT_GONE_TEXT);
          } else {
            undoFailed(UNDO_EDIT_FAILED_TEXT);
          }
        })();
      },
    });
    finishSaved();
  }

  async function doDelete(): Promise<boolean | undefined> {
    const supabase = createClient();
    if (shoppingEdit) {
      const { record: gone } = shoppingEdit;
      if ((await deleteShoppingItem(supabase, gone.id)) === "failed") {
        showToast({ text: DELETE_FAILED_TEXT, icon: null });
        return false;
      }
      const refreshed = waitListsRefreshed("shopping");
      notifyListsChanged("shopping");
      if (opener && opener.fallbacks.length > 0) {
        focusAfterSheet(refreshed, opener.fallbacks);
      }
      showToast({ text: text.toastDeleted, emphasis: gone.name, after: "." });
      finishSaved();
      return undefined;
    }
    if (!thingEdit) return undefined;
    const { record: original } = thingEdit;
    if ((await deleteTodo(supabase, original.id)) === "failed") {
      showToast({ text: DELETE_FAILED_TEXT, icon: null });
      return false;
    }
    const refreshed = waitListsRefreshed("todos");
    notifyListsChanged("todos");
    if (opener && opener.fallbacks.length > 0) {
      focusAfterSheet(refreshed, opener.fallbacks);
    }
    showToast({
      text: text.toastDeleted,
      emphasis: original.title,
      after: ".",
    });
    finishSaved();
    return undefined;
  }

  async function submit() {
    if (savingRef.current) return;
    if (isEdit) {
      if (!editReady) return;
      await submitEdit();
      return;
    }
    if (empty) return;
    if (type === "spesa") await submitShopping();
    else await submitThing();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  function onFieldKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    // Enter saves; Shift+Enter does not break the line either.
    event.preventDefault();
    if (!event.shiftKey) void submit();
  }

  function retryPeople() {
    setPeopleState({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  function retryEdit() {
    setEdit({ status: "loading" });
    setEditAttempt((value) => value + 1);
  }

  function handleClose() {
    setOpen(false);
    if (savedRef.current) {
      // Saved: the toast must survive, so no page load.
      if (direct) router.replace("/oggi");
      else router.back();
    } else if (direct) {
      // A normal page load: a fresh Today, the focus starts at the top
      window.location.assign(new URL("/oggi", window.location.href).href);
    } else {
      router.back();
    }
  }

  const buttonLabel =
    type === "spesa"
      ? shoppingSubmitLabel({
          empty,
          total: shoppingRows.length,
          fresh: freshEntries.length,
        })
      : todoSubmitLabel({ empty, otherNames });
  const allInList =
    type === "spesa" && shoppingRows.length > 0 && freshEntries.length === 0;

  const submitButton = isEdit ? (
    <Button
      type="submit"
      form={formId}
      full={!desktop}
      icon="check"
      loading={saving}
      disabled={!editReady || !formShown}
    >
      {text.save}
    </Button>
  ) : (
    <Button
      type="submit"
      form={formId}
      arrow
      arrowIcon="arrow-up-right"
      full={!desktop}
      loading={saving}
      disabled={empty || allInList}
    >
      {buttonLabel}
    </Button>
  );
  const removeLabel =
    editReady?.kind === "spesa" ? text.removeShopping : text.removeTodo;
  const removeButton = (
    <Button
      variant="pericolo"
      inactive={saving}
      onClick={() => setConfirmOpen(true)}
    >
      {removeLabel}
    </Button>
  );

  let footer;
  if (isEdit) {
    footer = formShown ? (
      desktop ? (
        <>
          {removeButton}
          {submitButton}
        </>
      ) : (
        <>
          {submitButton}
          {removeButton}
        </>
      )
    ) : undefined;
  } else {
    footer = submitButton;
  }

  // ----- The part under the selector, by type: the fields are there from the start
  const forAvatar = forPerson ? (
    <Avatar name={forPerson.name} color={forPerson.color} size="xs" nameShown />
  ) : undefined;
  const showBlock = isEdit ? formShown : true;
  const dateField = (
    <DateField
      id={dateId}
      label={text.dateTodo}
      value={dueDate}
      clearable
      readOnly={saving}
      help={
        dateManual === undefined && phraseDate !== null
          ? text.fromPhrase
          : undefined
      }
      error={dateError}
      onChange={(event) => changeDate(event.target.value)}
    />
  );
  const whoGroup = (
    <WhoManyGroup
      id={`${fieldsPrefix}-occupa`}
      people={whoList}
      meId={meId}
      chosenIds={assigneeIds}
      onToggle={toggleAssignee}
      fromPhrase={
        assigneeManual === undefined &&
        useParsed &&
        common?.assigneeWritten === true
      }
    />
  );
  const authorName = record?.createdById
    ? people.find((person) => person.id === record.createdById)?.name
    : undefined;
  const visibilityGroup = (
    <VisibilityGroup
      id={visibilityId}
      isPrivate={isPrivate}
      onChange={changeVisibility}
      lockedText={
        isAuthor
          ? undefined
          : authorName
            ? t(text.lockedBy, { name: authorName })
            : brandText(text.lockedGone)
      }
    />
  );

  let typeBlock: ReactNode = null;
  if (showBlock && type === "spesa" && isEdit) {
    typeBlock = (
      <>
        <TextField
          id={quantityId}
          label={text.quantity}
          value={quantity}
          readOnly={saving}
          error={quantityError ?? undefined}
          onChange={(event) => {
            setQuantity(event.target.value);
            setQuantityError(null);
            setSaveFailed(false);
            setGoneAlert(false);
          }}
        />
        <WhoManyGroup
          id={`${fieldsPrefix}-occupa`}
          people={whoList}
          meId={meId}
          chosenIds={whoIds}
          onToggle={toggleShoppingWho}
        />
      </>
    );
  } else if (showBlock && type === "spesa") {
    typeBlock = (
      <>
        <ShoppingPreview rows={shoppingRows} />
        <WhoManyGroup
          id={`${fieldsPrefix}-occupa`}
          people={whoList}
          meId={meId}
          chosenIds={whoIds}
          onToggle={toggleShoppingWho}
        />
      </>
    );
  } else if (showBlock && type === "da-fare") {
    typeBlock = (
      <>
        {forPerson ? (
          <div className="gruppo-chip" aria-live="polite">
            {isEdit ? (
              <RemovableLabel
                leading={forAvatar}
                removeLabel={t(text.removeFor, { name: forPerson.name })}
                onRemove={removeFor}
                testId="aggiungi-togli-per"
              >
                {t(text.forPerson, { name: forPerson.name })}
              </RemovableLabel>
            ) : (
              <Chip static leading={forAvatar}>
                {t(text.forPerson, { name: forPerson.name })}
              </Chip>
            )}
          </div>
        ) : null}
        {dateField}
        {whoGroup}
        {visibilityGroup}
      </>
    );
  }

  const kindIcon = editKind === "spesa" ? "shopping-basket" : "square-check";

  let body: ReactNode;
  if (isEdit && !formShown) {
    if (edit?.status === "gone") {
      body = (
        <EmptyState
          icon={kindIcon}
          title={GONE_TITLE}
          text={GONE_TEXT}
          actions={
            <Button
              variant="secondary"
              full
              onClick={() => setCloseRequested(true)}
              data-testid="aggiungi-gone-chiudi"
            >
              {text.close}
            </Button>
          }
        />
      );
    } else if (edit?.status === "failed") {
      body = (
        <Alert
          variant="errore"
          action={
            <Button variant="link" onClick={retryEdit}>
              {text.retry}
            </Button>
          }
        >
          {LOAD_FAILED_TEXT}
        </Alert>
      );
    } else {
      body = (
        <SkeletonGroup data-testid="aggiungi-caricamento">
          <Skeleton shape="riga" />
          <Skeleton shape="testo-corto" />
          <Skeleton shape="riga" />
        </SkeletonGroup>
      );
    }
  } else {
    body = (
      <form id={formId} className="modulo-foglio" onSubmit={onSubmit}>
        <div className={cx("campo", error && "campo--errore")}>
          <label className="visivamente-nascosto" htmlFor={fieldId}>
            {editKind === "spesa"
              ? text.fieldLabelName
              : isEdit
                ? text.fieldLabelTitle
                : text.fieldLabelAdd}
          </label>
          <textarea
            ref={fieldRef}
            id={fieldId}
            className="campo-frase"
            rows={2}
            placeholder={placeholderOf(type)}
            value={phrase}
            readOnly={saving}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => changePhrase(event.target.value)}
            onKeyDown={onFieldKeyDown}
          />
          {error ? (
            <p className="campo__errore" id={errorId}>
              <Icon name="triangle-alert" size="s" />
              {error}
            </p>
          ) : null}
        </div>

        {isEdit ? null : (
          <div className="contenitore-selettore">
            <SegmentedControl<ThingType | "scadenza">
              aria-label={text.typeLabel}
              paper
              value={type}
              onChange={pickType}
              options={[
                {
                  value: "da-fare",
                  label: text.typeTodo,
                  icon: "square-check",
                },
                {
                  value: "spesa",
                  label: text.typeShopping,
                  icon: "shopping-basket",
                },
                {
                  value: "scadenza",
                  label: text.typeDeadline,
                  icon: "file-clock",
                },
              ]}
            />
          </div>
        )}

        {peopleState.status === "error" ? (
          <Alert
            variant="errore"
            action={
              <Button variant="link" onClick={retryPeople}>
                {text.retry}
              </Button>
            }
          >
            {brandText(text.peopleFailed)}
          </Alert>
        ) : null}

        {typeBlock}

        {goneAlert ? (
          <Alert
            variant="errore"
            action={
              <Button
                variant="link"
                onClick={() => setCloseRequested(true)}
                data-testid="aggiungi-gone-avviso-chiudi"
              >
                {text.close}
              </Button>
            }
          >
            {GONE_ALERT_TEXT}
          </Alert>
        ) : null}

        {saveFailed ? (
          <Alert variant="errore" alertRef={showSaveAlert}>
            {SAVE_FAILED_THING_TEXT}
          </Alert>
        ) : null}
      </form>
    );
  }

  // The notice about the gone thing takes the focus when it appears.
  useEffect(() => {
    if (!goneAlert) return;
    document
      .querySelector<HTMLElement>('[data-testid="aggiungi-gone-avviso-chiudi"]')
      ?.focus();
  }, [goneAlert]);

  return (
    <>
      <Sheet
        open={open}
        title={isEdit ? text.sheetTitleEdit : text.sheetTitleAdd}
        info={
          <>
            {text.sheetInfo}
            {desktop ? (
              <>
                {" "}
                <kbd className="kbd" aria-hidden="true">
                  {text.escKey}
                </kbd>
              </>
            ) : null}
          </>
        }
        locked={saving || confirmOpen}
        closeRequested={closeRequested}
        onClose={handleClose}
        className={saving ? "is-in-corso" : undefined}
        footerEnd={!isEdit}
        footer={footer}
        data-testid="aggiungi-foglio"
      >
        {body}
      </Sheet>
      <ConfirmDialog
        open={confirmOpen && editReady !== null}
        aboveSheet
        onClose={() => setConfirmOpen(false)}
        title={t(text.deleteTitle, {
          title: shoppingEdit?.record.name ?? record?.title ?? "",
        })}
        text={deleteConsequence(
          editReady?.kind ?? "da-fare",
          Boolean(record?.isPrivate),
        )}
        actions={[
          {
            label: removeLabel,
            variant: "pericolo-pieno",
            onClick: doDelete,
          },
        ]}
        errorText={DELETE_FAILED_TEXT}
        data-testid="aggiungi-elimina-dialogo"
      />
    </>
  );
}
