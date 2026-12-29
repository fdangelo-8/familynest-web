"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  createEvent,
  createEventArgs,
  type CreateEventInput,
} from "../../lib/create-event";
import { canKeepLocalCopy } from "../../lib/device-data";
import { notifyEventsChanged } from "../../lib/events-changed";
import { it as offlineTexts } from "../offline/messages/it";
import {
  knownQueueIdentity,
  readQueueIdentity,
} from "../../lib/offline-identity";
import { enqueue } from "../../lib/offline-queue";
import { undoQueued } from "../../lib/offline-send";
import { findEventConflicts } from "../../lib/event-conflicts";
import { toDayKey, toTimeFieldValue } from "../../lib/datetime";
import { t } from "../../lib/i18n";
import { createClient } from "../../lib/supabase/client";
import { useNest } from "../ui/AppFrame/NestProvider";
import { Alert } from "../ui/Alert/Alert";
import { Avatar } from "../ui/Avatar/Avatar";
import { Button } from "../ui/Button/Button";
import { DateField, FieldGroup, TextField, TimeField } from "../ui/Field/Field";
import { Icon } from "../ui/Icon/Icon";
import { useLens } from "../ui/Lens/Lens";
import { List, ListRow } from "../ui/List/List";
import { PersonPicker } from "../ui/PersonPicker/PersonPicker";
import { Sheet, SheetFooter } from "../ui/Sheet/Sheet";
import { useToast } from "../ui/Toast/ToastProvider";
import { Toggle } from "../ui/Toggle/Toggle";
import { VisuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden";
import { ConflictSheet } from "./EventConflicts";
import { EventCheckStep } from "./EventCheckStep";
import {
  NotesSheet,
  PlaceSheet,
  ReminderSheet,
  RepeatSheet,
  RidesSheet,
  VisibilitySheet,
} from "./EventInnerSheets";
import {
  PHRASE_MAX,
  TITLE_MAX,
  addedText,
  alignSeries,
  cleanTitle,
  conflictCards,
  hasChild,
  newDraft,
  overlapDay,
  readPhrase,
  repeatSummary,
  reminderSummary,
  shiftedEnd,
  startVisibility,
  timesOf,
  toCreateInput,
  validateDraft,
  visibilitySummary,
  withDay,
  type DeducedField,
  type Draft,
  type PhraseReading,
  type Rider,
} from "./event-model";
import { it } from "./messages/it";
import {
  loadPeople,
  meFirst,
  type LoadedPeople,
  type NestPerson,
  type PeopleState,
} from "./people";
import { deleteNewEvent } from "./save";

const text = it.event;

type Step = "fields" | "phrase" | "check";
type Inner =
  "repeat" | "place" | "rides" | "reminder" | "visibility" | "notes" | null;

type Check = {
  reading: PhraseReading;
  draft: Draft;
  /** The fields the phrase left out and nobody has checked yet */
  unverified: DeducedField[];
};

type Conflicts = {
  title: string;
  ask: string;
  cards: ReturnType<typeof conflictCards>;
};

/**
 * The sheet «Nuovo impegno» (A2, #535): fields, or a phrase to check, then
 * the overlaps before saving. Everything typed is read in the browser; only
 * what is saved travels, never the phrase.
 */
export function EventSheet({
  direct,
  day,
  startText,
}: {
  /** Opened by its own address (typed, reload): closing goes to Oggi */
  direct: boolean;
  /** `?giorno=` of the address, already checked */
  day: string | null;
  /** Text left by the search: the sheet starts on the phrase */
  startText: string | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [lens] = useLens();
  const { defaultVisibility } = useNest();
  const uid = useId();
  const ids = `n-${uid}`;

  const [todayKey] = useState(() => toDayKey(new Date()));
  const [open, setOpen] = useState(true);
  const [closeRequested, setCloseRequested] = useState(false);
  const [step, setStep] = useState<Step>(startText ? "phrase" : "fields");
  const [peopleState, setPeopleState] = useState<PeopleState>({
    status: "loading",
  });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft>(() =>
    newDraft({
      now: new Date(),
      day,
      visibility: startVisibility(lens, defaultVisibility),
      meId: null,
    }),
  );
  // The values the sheet opened with: the phrase starts from these, never
  // from what was typed in the fields before.
  const [initialDraft] = useState<Draft>(draft);
  const [attempted, setAttempted] = useState(false);
  const [phrase, setPhrase] = useState(startText ?? "");
  const [phraseError, setPhraseError] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [checkAttempted, setCheckAttempted] = useState(false);
  const [inner, setInner] = useState<Inner>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<
    "server" | "offline" | "full" | null
  >(null);
  const [conflicts, setConflicts] = useState<Conflicts | null>(null);
  const [, bump] = useState(0);

  const savingRef = useRef(false);
  const savedRef = useRef<string | null>(null);
  // Saved on the phone: closing stays on the page underneath
  const queuedRef = useRef(false);
  const touchedPeople = useRef(false);
  const peopleLoad = useRef<Promise<LoadedPeople> | null>(null);
  const requestId = useRef<string>("");
  const focusTarget = useRef<string | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);

  // One request id for the whole sheet: the same save sent twice gives the
  // same event, never two.
  useEffect(() => {
    requestId.current = crypto.randomUUID();
  }, []);

  // The people of the Nest, with who the user is.
  useEffect(() => {
    let alive = true;
    const load = loadPeople();
    peopleLoad.current = load;
    void load.then((state) => {
      if (!alive) return;
      setPeopleState(state);
      const me = state.meId;
      if (me && !touchedPeople.current) {
        setDraft((current) =>
          current.memberIds.length === 0
            ? { ...current, memberIds: [me] }
            : current,
        );
      }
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
  const errors = attempted ? validateDraft(draft) : {};
  const checkErrors = check && checkAttempted ? validateDraft(check.draft) : {};

  // Focus moved by the code after a step or a sheet changed: an `id`, or a
  // selector when it holds a bracket.
  useEffect(() => {
    const target = focusTarget.current;
    if (!target) return;
    focusTarget.current = null;
    // Several candidates, separated by « || »: the first one that exists
    for (const candidate of target.split(" || ")) {
      const element = candidate.includes("[")
        ? document.querySelector<HTMLElement>(candidate)
        : document.getElementById(candidate);
      if (element) {
        element.focus();
        break;
      }
    }
  });

  function focusLater(target: string) {
    focusTarget.current = target;
    bump((value) => value + 1);
  }

  // The notice of a failed save takes the focus.
  useEffect(() => {
    if (saveError) alertRef.current?.focus();
  }, [saveError]);

  function change(patch: Partial<Draft>) {
    setSaveError(null);
    setDraft((current) => ({ ...current, ...patch }));
  }

  function changeDay(value: string) {
    setSaveError(null);
    setDraft((current) => withDay(current, value));
  }

  function changeFrom(from: string) {
    setSaveError(null);
    setDraft((current) => ({
      ...current,
      from,
      to: shiftedEnd(current.from, current.to, from),
    }));
  }

  function changePeople(memberIds: string[]) {
    touchedPeople.current = true;
    const withChild = people.some(
      (person) => person.kind === "child" && memberIds.includes(person.id),
    );
    change({
      memberIds,
      // Without a child the rides are not asked: they are forgotten
      ...(withChild
        ? {}
        : {
            escort: { id: null, undecided: false },
            pickup: { id: null, undecided: false },
          }),
    });
  }

  function focusFirstError(
    found: ReturnType<typeof validateDraft>,
    prefix: string,
  ) {
    const inCheck = prefix.endsWith("-c");
    if (found.title) {
      // In the check step the title is a text field only after «Cambia»
      focusLater(
        inCheck
          ? `${prefix}-titolo || [data-testid="aggiungi-controlla"] .riga-dedotta button`
          : `${prefix}-titolo`,
      );
    } else if (found.time) {
      focusLater(
        inCheck
          ? `${prefix}-dalle || [data-testid="aggiungi-cambia-ora"] || [data-testid="aggiungi-altra-ora"]`
          : `${prefix}-dalle`,
      );
    } else if (found.people) {
      focusLater(
        `[data-testid="${inCheck ? "aggiungi-controlla-per-chi" : "aggiungi-per-chi"}"] button`,
      );
    }
  }

  /**
   * No network, in the installed app: the event waits on the phone (#691).
   * False when it cannot (a browser tab, a shared phone): the sheet then says
   * it was not saved.
   */
  async function keepForLater(input: CreateEventInput): Promise<boolean> {
    if (!canKeepLocalCopy()) return false;
    let identity = knownQueueIdentity();
    if (!identity) {
      const read = await readQueueIdentity(createClient());
      if (read.status !== "ok") return false;
      identity = read.identity;
    }
    const params = createEventArgs({ ...input, clientRequestId: null });
    const queued = await enqueue({
      type: "create_event",
      params,
      ...identity,
      clientRequestId: requestId.current,
    });
    if (!queued.ok) {
      if (queued.reason !== "full") return false;
      setSaveError("full");
      return true;
    }
    queuedRef.current = true;
    showToast({
      text: offlineTexts.saved,
      icon: null,
      duration: 6000,
      onUndo: () => {
        void (async () => {
          const undone = await undoQueued(createClient(), queued.id);
          showToast(
            undone
              ? { text: offlineTexts.undone, icon: null, duration: 3000 }
              : { text: text.undoFailed, icon: null },
          );
        })();
      },
    });
    setCloseRequested(true);
    return true;
  }

  /** The whole save: checks, overlaps, `create_event`, the way out. */
  async function save(
    source: Draft,
    unverified: readonly DeducedField[],
    skipOverlaps: boolean,
  ) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      // The people may still be arriving: wait for them (the user is one).
      let list = people;
      let me = meId;
      // The series always agrees with its first day: the database would
      // refuse it, and the notice of a failed save would be false
      let working = alignSeries(source);
      if (peopleState.status === "loading" && peopleLoad.current) {
        const loaded = await peopleLoad.current;
        me = loaded.meId;
        if (loaded.status === "ready") list = loaded.people;
        if (working.memberIds.length === 0 && me) {
          working = { ...working, memberIds: [me] };
        }
      }
      const found = validateDraft(working);
      if (step === "check") setCheckAttempted(true);
      else setAttempted(true);
      if (Object.keys(found).length > 0) {
        focusFirstError(found, step === "check" ? `${ids}-c` : ids);
        return;
      }
      const input = toCreateInput(working, list, requestId.current, unverified);
      // Without network the overlaps are not checked: the event waits.
      if (!navigator.onLine) {
        if (!(await keepForLater(input))) setSaveError("offline");
        return;
      }
      const supabase = createClient();
      const { start, end } = timesOf(working);
      const withChild = hasChild(working, list);
      if (!skipOverlaps && !working.allDay) {
        const result = await findEventConflicts(supabase, {
          startsAt: start,
          endsAt: end,
          memberIds: working.memberIds,
          escortId: withChild ? working.escort.id : null,
          pickupId: withChild ? working.pickup.id : null,
        });
        if (result.ok && result.conflicts.length > 0) {
          const rows = [...result.conflicts].sort((a, b) =>
            a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : 0,
          );
          const first = rows[0]!;
          const mine = first.memberId === me;
          const who = list.find((person) => person.id === first.memberId);
          const when = t(text.overlapAt, {
            day: overlapDay(first.startsAt, todayKey),
            time: toTimeFieldValue(first.startsAt),
          });
          setConflicts({
            title: mine
              ? t(text.overlapMine, { when })
              : t(text.overlapOther, { when, name: who?.name ?? "" }),
            ask: mine
              ? text.overlapAskMine
              : t(text.overlapAskOther, { name: who?.name ?? "" }),
            cards: conflictCards(rows),
          });
          return;
        }
      }
      const created = await createEvent(supabase, input);
      if (!created.ok) {
        if (created.reason !== "network") setSaveError("server");
        else if (!(await keepForLater(input))) setSaveError("offline");
        return;
      }
      notifyEventsChanged();
      savedRef.current = `/calendario/giorno?giorno=${working.day}`;
      showToast({
        text: addedText(working, todayKey),
        icon: null,
        duration: 6000,
        onUndo: () => {
          void (async () => {
            const undone = await deleteNewEvent(supabase, created.id);
            if (undone) notifyEventsChanged();
            showToast(
              undone
                ? { text: text.undone, icon: null, duration: 3000 }
                : { text: text.undoFailed, icon: null },
            );
          })();
        },
      });
      setCloseRequested(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function handleClose() {
    setOpen(false);
    const target = savedRef.current;
    if (target) router.replace(target);
    // Saved on the phone: a page load would fail without network.
    else if (queuedRef.current) {
      if (!direct) router.back();
    } else if (direct) {
      // A normal page load: a fresh Today, the focus starts at the top
      window.location.assign(new URL("/oggi", window.location.href).href);
    } else router.back();
  }

  // ----- The phrase
  function openPhrase() {
    setPhraseError(null);
    focusTarget.current = `${ids}-frase`;
    setStep("phrase");
  }

  function backToFields() {
    // Back to the fields as they were: the text of the phrase is lost
    setPhrase("");
    setPhraseError(null);
    focusTarget.current =
      cleanTitle(draft.title) === ""
        ? `[data-testid="aggiungi-frase-link"]`
        : `${ids}-titolo`;
    setStep("fields");
  }

  function nextFromPhrase() {
    // The rest takes the starting values of the sheet, not what was typed
    const base: Draft = {
      ...initialDraft,
      memberIds: meId ? [meId] : initialDraft.memberIds,
    };
    const reading = readPhrase(phrase, { base, todayKey, people });
    if (!reading) {
      setPhraseError(text.phraseMissing);
      focusTarget.current = `${ids}-frase`;
      return;
    }
    setPhraseError(null);
    setCheckAttempted(false);
    setCheck({ reading, draft: reading.draft, unverified: reading.deduced });
    focusTarget.current = `[data-testid="aggiungi-controlla"] button`;
    setStep("check");
  }

  function backToPhrase() {
    focusTarget.current = `${ids}-frase`;
    setStep("phrase");
  }

  function changeCheck(patch: Partial<Draft>) {
    setSaveError(null);
    setCheck((current) =>
      current ? { ...current, draft: { ...current.draft, ...patch } } : current,
    );
  }

  function changeCheckDay(value: string) {
    setSaveError(null);
    setCheck((current) =>
      current ? { ...current, draft: withDay(current.draft, value) } : current,
    );
  }

  function confirmCheck(field: DeducedField) {
    setCheck((current) =>
      current
        ? {
            ...current,
            unverified: current.unverified.filter((f) => f !== field),
          }
        : current,
    );
  }

  function changeTimeFromOverlap() {
    setConflicts(null);
    focusTarget.current =
      step === "check"
        ? `[data-testid="aggiungi-cambia-ora"], [data-testid="aggiungi-altra-ora"]`
        : `${ids}-dalle`;
  }

  function applyInner(patch: Partial<Draft>) {
    change(patch);
  }

  function onTitleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void save(draft, [], false);
  }

  const withChild = hasChild(draft, people);
  const innerProps = {
    draft,
    people,
    meId,
    onApply: applyInner,
    onClose: () => setInner(null),
  };
  const personOf = (id: string | null) =>
    id ? people.find((person) => person.id === id) : undefined;

  function rideRow(label: string, rider: Rider, id: string) {
    const person = personOf(rider.id);
    return (
      <li className="riga-dato riga-dato--a-filo" key={id}>
        <span className="riga-dato__testo">
          <span className="riga-dato__etichetta">{label}</span>
          <span className="riga-dato__valore">
            {person ? (
              <span className="riga-dato__persona">
                <Avatar
                  name={person.name}
                  color={person.color}
                  initials={person.initials}
                  size="s"
                  nameShown
                />
                {person.name}
              </span>
            ) : rider.undecided ? (
              text.undecided
            ) : (
              text.nobody
            )}
          </span>
        </span>
        <Button variant="link" onClick={() => setInner("rides")}>
          {text.change} <VisuallyHidden>{label}</VisuallyHidden>
        </Button>
      </li>
    );
  }

  const peopleBlock =
    peopleState.status === "error" ? (
      <Alert
        variant="errore"
        action={
          <Button
            variant="link"
            onClick={() => {
              setPeopleState({ status: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            {text.retry}
          </Button>
        }
      >
        {text.peopleFailed}
      </Alert>
    ) : (
      <PersonPicker
        label={text.forWhom}
        loading={peopleState.status === "loading"}
        people={meFirst(people, meId)}
        value={draft.memberIds}
        error={errors.people}
        onChange={changePeople}
        data-testid="aggiungi-per-chi"
      />
    );

  const saveAlert = saveError ? (
    <Alert
      variant="errore"
      alertRef={alertRef}
      tabIndex={-1}
      action={
        <Button
          variant="link"
          onClick={() =>
            void (step === "check" && check
              ? save(check.draft, check.unverified, false)
              : save(draft, [], false))
          }
        >
          {text.retry}
        </Button>
      }
      data-testid="aggiungi-errore-salvataggio"
    >
      {saveError === "full"
        ? offlineTexts.full
        : saveError === "offline"
          ? text.offline
          : text.saveFailed}
    </Alert>
  ) : null;

  const fields = (
    <div className="nuovo-impegno" data-testid="aggiungi-campi">
      {saveAlert}
      <TextField
        id={`${ids}-titolo`}
        className="campo--segnaposto"
        label={text.titleLabel}
        value={draft.title}
        maxLength={TITLE_MAX}
        error={errors.title}
        autoComplete="off"
        onChange={(event) => change({ title: event.target.value })}
        onKeyDown={onTitleKeyDown}
      />
      {cleanTitle(draft.title) === "" ? (
        <Button
          variant="link"
          className="nuovo-impegno__frase"
          onClick={openPhrase}
          data-testid="aggiungi-frase-link"
        >
          {text.phraseLink}
        </Button>
      ) : null}
      <div className="nuovo-impegno__orari">
        <FieldGroup>
          <DateField
            id={`${ids}-giorno`}
            label={text.dayLabel}
            className="campo-orari__giorno"
            value={draft.day}
            onChange={(event) => changeDay(event.target.value)}
          />
          {draft.allDay ? null : (
            <FieldGroup columns>
              <TimeField
                id={`${ids}-dalle`}
                label={text.fromLabel}
                value={draft.from}
                onChange={(event) => changeFrom(event.target.value)}
              />
              <TimeField
                id={`${ids}-alle`}
                label={text.toLabel}
                value={draft.to}
                error={errors.time}
                onChange={(event) => change({ to: event.target.value })}
              />
            </FieldGroup>
          )}
        </FieldGroup>
      </div>
      <div className="nuovo-impegno__giorno-intero">
        <Icon name="sun" size="l" />
        <span className="nuovo-impegno__giorno-intero-testo">
          {text.allDay}
        </span>
        <Toggle
          aria-label={text.allDay}
          checked={draft.allDay}
          onChange={(allDay) => change({ allDay })}
        />
      </div>
      <div className="nuovo-impegno__per-chi">
        <p className="nuovo-impegno__etichetta">{text.forWhom}</p>
        {peopleBlock}
      </div>
      <List flush className="nuovo-impegno__righe">
        <ListRow
          icon="repeat"
          title={text.repeatRow}
          text={repeatSummary(draft)}
          arrow
          onClick={() => setInner("repeat")}
        />
        <ListRow
          icon="map-pin"
          title={text.placeRow}
          text={draft.place.trim() === "" ? text.placeEmpty : draft.place}
          arrow
          onClick={() => setInner("place")}
        />
        {withChild ? rideRow(text.ridesTakes, draft.escort, "escort") : null}
        {withChild ? rideRow(text.ridesPicks, draft.pickup, "pickup") : null}
        {draft.allDay ? null : (
          <ListRow
            icon="bell"
            title={text.reminderRow}
            text={reminderSummary(draft)}
            arrow
            onClick={() => setInner("reminder")}
          />
        )}
        <ListRow
          icon="eye"
          title={text.visibilityRow}
          text={visibilitySummary(draft, people)}
          arrow
          onClick={() => setInner("visibility")}
        />
        <ListRow
          icon="sticky-note"
          title={text.notesRow}
          text={draft.notes.trim() === "" ? undefined : draft.notes}
          arrow
          onClick={() => setInner("notes")}
        />
      </List>
    </div>
  );

  const phraseStep = (
    <div className="nuovo-impegno" data-testid="aggiungi-frase">
      <TextField
        multiline
        className="campo--frase"
        rows={2}
        id={`${ids}-frase`}
        label={text.phraseLabel}
        value={phrase}
        maxLength={PHRASE_MAX}
        help={text.phraseHint}
        error={phraseError ?? undefined}
        onChange={(event) => {
          setPhrase(event.target.value.replace(/\r\n|\r|\n/g, " "));
          setPhraseError(null);
        }}
      />
      <List flush className="nuovo-impegno__righe">
        <ListRow
          icon="pencil"
          title={text.phraseManual}
          onClick={backToFields}
          data-testid="aggiungi-campi-a-mano"
        />
      </List>
    </div>
  );

  const body =
    step === "phrase" ? (
      phraseStep
    ) : step === "check" && check ? (
      <>
        {saveAlert}
        <EventCheckStep
          idPrefix={`${ids}-c`}
          draft={check.draft}
          reading={check.reading}
          unverified={check.unverified}
          people={people}
          meId={meId}
          todayKey={todayKey}
          errors={checkErrors}
          onChange={changeCheck}
          onChangeDay={changeCheckDay}
          onConfirm={confirmCheck}
        />
      </>
    ) : (
      fields
    );

  const sheetProps =
    step === "fields"
      ? {
          action: {
            label: text.save,
            busy: saving,
            // Looks off without a title, but stays tappable: it explains why
            muted: cleanTitle(draft.title) === "",
            onClick: () => void save(draft, [], false),
          },
        }
      : step === "phrase"
        ? {
            footer: (
              <SheetFooter
                cancelLabel={text.cancel}
                onCancel={backToFields}
                action={{ label: text.phraseNext, onClick: nextFromPhrase }}
              />
            ),
          }
        : {
            footer: (
              <SheetFooter
                cancelLabel={text.checkBack}
                onCancel={backToPhrase}
                action={{
                  label: text.checkAdd,
                  loading: saving,
                  onClick: () =>
                    check
                      ? void save(check.draft, check.unverified, false)
                      : undefined,
                }}
              />
            ),
          };

  return (
    <>
      <Sheet
        open={open}
        title={step === "check" ? text.checkTitle : text.sheetTitle}
        // The fields fill the height; the phrase and the check are as tall as
        // their content
        tall={step === "fields"}
        className="modale--impegno"
        locked={saving}
        closeRequested={closeRequested}
        onClose={handleClose}
        data-testid="aggiungi-foglio"
        {...sheetProps}
      >
        {body}
      </Sheet>
      {inner === "repeat" ? (
        <RepeatSheet {...innerProps} />
      ) : inner === "place" ? (
        <PlaceSheet {...innerProps} />
      ) : inner === "rides" ? (
        <RidesSheet {...innerProps} />
      ) : inner === "reminder" ? (
        <ReminderSheet {...innerProps} />
      ) : inner === "visibility" ? (
        <VisibilitySheet {...innerProps} />
      ) : inner === "notes" ? (
        <NotesSheet {...innerProps} />
      ) : null}
      {conflicts ? (
        <ConflictSheet
          title={conflicts.title}
          eventTitle={cleanTitle(
            (step === "check" && check ? check.draft : draft).title,
          )}
          ask={conflicts.ask}
          cards={conflicts.cards}
          people={people}
          onChangeTime={changeTimeFromOverlap}
          onSaveAnyway={() => {
            setConflicts(null);
            void save(
              step === "check" && check ? check.draft : draft,
              step === "check" && check ? check.unverified : [],
              true,
            );
          }}
          onClose={changeTimeFromOverlap}
        />
      ) : null}
    </>
  );
}
