"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SourceLabel } from "@/components/calendario/SourceLabel";
import type { EventMember } from "@/components/evento-modulo/model";
import { BarAction } from "@/components/ui/AppFrame/BarAction";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { AvatarStack } from "@/components/ui/AvatarStack/AvatarStack";
import { Button } from "@/components/ui/Button/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { Icon } from "@/components/ui/Icon/Icon";
import { useMediaQuery } from "@/components/ui/overlay";
import { PageError } from "@/components/ui/PageError/PageError";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { addDaysToDayKey, formatTime, toDayKey } from "@/lib/datetime";
import { formatDayInSentence } from "@/lib/event-texts";
import type { EventCalendarLink } from "@/lib/household-events";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import { setAlsoOn, type AlsoOnRetry } from "./also-on";
import { startDeletion } from "./deletion";
import { DetailSkeleton } from "./DetailSkeleton";
import {
  byIds,
  canChangeRides,
  deletedText,
  deleteText,
  lastDayKey,
  maskedTitle,
  onlyDayLabel,
  othersSeeNames,
  othersSeeText,
  reminderText,
  repeatText,
  showRides,
  verifySentence,
  visibilityText,
  whenText,
  whoText,
} from "./detail-model";
import { EditEventSheet, type EditFocus } from "./EditEventSheet";
import { MaskedEventContent, MaskedEventPage } from "./OccupiedView";
import {
  capitalizeFirst,
  formatDayHeading,
  isFirstOccurrence,
  mapsUrl,
  timeTexts,
} from "./model";
import type { DetailOccurrence } from "./occurrence";
import { RidesSheet } from "./RidesSheet";
import { confirmFields } from "./save";
import { useEventDetail } from "./useEventDetail";
import { VisibilitySheet } from "./VisibilitySheet";

const m = it.impegno;

/** `page`: A3 on its own address. `panel`: inside `Panel` (#1024, A4c). */
export type EventDetailVariant = "page" | "panel";

/** What the one who holds the body needs for its own head and foot. */
export type EventDetailParts = {
  /** Title of the event, only once it is read */
  title: string | null;
  body: ReactNode;
  /** «Modifica»: null when it is not there; `ready` false while reading */
  edit: { ready: boolean; open: () => void } | null;
  /** «Elimina»: same rule */
  remove: { ready: boolean; open: () => void } | null;
};

export type EventDetailBodyProps = {
  eventId: string;
  /** Day of the occurrence (`YYYY-MM-DD`), or null */
  day: string | null;
  /**
   * A new value starts from the skeleton with every sheet closed (another
   * event in the same panel). Left alone, a new id or day after a save keeps
   * what is on screen until the new reading.
   */
  instance?: string;
  variant: EventDetailVariant;
  /** The form saved: the event has this id and day now (the address follows) */
  onSaved: (id: string, day: string) => void;
  /** Deletion confirmed (it waits for «Annulla»): leave the detail */
  onDeleted: (occurrence: DetailOccurrence) => void;
  /** Something of the event changed: a list behind the detail reads again */
  onChanged?: () => void;
  children?: (parts: EventDetailParts) => ReactNode;
};

type RowAction =
  | { kind: "button"; label: string; name: string; onClick: () => void }
  | { kind: "link"; label: string; name: string; href: string };

type RowPerson = Pick<EventMember, "name" | "color">;

/** A «dato che si cambia» row: label, value (with the people), action on the right. */
function Row({
  label,
  value,
  people,
  note = false,
  action,
  testId,
}: {
  label: string;
  value: ReactNode;
  people?: ReadonlyArray<RowPerson>;
  note?: boolean;
  action?: RowAction;
  testId?: string;
}) {
  const withPeople = people !== undefined && people.length > 0;
  return (
    <li className="riga-dato riga-dato--2" data-testid={testId}>
      <span className="riga-dato__testo">
        <span className="riga-dato__etichetta">{label}</span>
        <span
          className={
            withPeople
              ? "riga-dato__valore riga-dato__valore--con-testa"
              : note
                ? "riga-dato__valore riga-dato__valore--nota"
                : "riga-dato__valore"
          }
        >
          {withPeople
            ? people.map((person) => (
                <Avatar
                  key={person.name}
                  name={person.name}
                  color={person.color}
                  nameShown
                />
              ))
            : null}
          <span className="riga-dato__valore-testo">{value}</span>
        </span>
      </span>
      {action?.kind === "link" ? (
        <a
          className="btn-link"
          href={action.href}
          aria-label={action.name}
          target="_blank"
          rel="noopener noreferrer"
        >
          {action.label}
        </a>
      ) : action?.kind === "button" ? (
        <Button
          variant="link"
          aria-label={action.name}
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      ) : null}
    </li>
  );
}

/** «https://…» only: the place is then a link, never any other scheme. */
function isHttpsAddress(place: string): boolean {
  try {
    return new URL(place).protocol === "https:";
  } catch {
    return false;
  }
}

/** Under the head of the panel: «Oggi, mercoledì 17 novembre». */
function panelDay(startKey: string, now: Date): string {
  const today = toDayKey(now);
  const day = formatDayInSentence(startKey, now);
  if (startKey === today) return t(m.panelToday, { day });
  if (startKey === addDaysToDayKey(today, 1)) {
    return t(m.panelTomorrow, { day });
  }
  return formatDayHeading(startKey, now);
}

/** The value of «Quando» in the panel: the day is already above it. */
function panelWhen(occurrence: DetailOccurrence, now: Date): string {
  if (occurrence.allDay) {
    const startKey = toDayKey(occurrence.startsAt);
    return lastDayKey(occurrence.startsAt, occurrence.endsAt) <= startKey
      ? m.whenAllDayShort
      : whenText(occurrence, now);
  }
  const { spoken } = timeTexts(occurrence.startsAt, occurrence.endsAt);
  return capitalizeFirst(spoken);
}

/**
 * The detail of one occurrence (A3 #536) with its states, sheets and
 * confirmation: the page of `/impegni/<id>` and the panel of Oggi (#1024) use
 * the same one. The event is read in the browser.
 */
export function EventDetailBody({
  eventId,
  day,
  instance = "",
  variant,
  onSaved,
  onDeleted,
  onChanged,
  children,
}: EventDetailBodyProps) {
  const detail = useEventDetail(eventId, day, instance);
  const { showToast, hideToast } = useToast();
  // From 1024 px the bar has no action: the page has its own «Modifica».
  const wide = useMediaQuery("(min-width: 1024px) and (min-height: 600px)");
  // Only used once the event is read, so it never reaches the server HTML.
  const [now] = useState(() => new Date());
  const [editing, setEditing] = useState<{ focusOn?: EditFocus } | null>(null);
  const [ridesOpen, setRidesOpen] = useState(false);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // «Sì, confermo»: working, and fading out before it leaves the page.
  const [confirming, setConfirming] = useState(false);
  const [fading, setFading] = useState(false);
  // The event is saved but «Anche su» failed: what to send again.
  const [alsoOnRetry, setAlsoOnRetry] = useState<AlsoOnRetry | null>(null);
  const [alsoOnBusy, setAlsoOnBusy] = useState(false);
  // The title of the page, the day of the panel: where «Riprova» lands.
  const headRef = useRef<HTMLElement | null>(null);
  const setHead = useCallback((node: HTMLElement | null) => {
    headRef.current = node;
  }, []);
  const retried = useRef(false);

  const [shownInstance, setShownInstance] = useState(instance);
  if (shownInstance !== instance) {
    setShownInstance(instance);
    setEditing(null);
    setRidesOpen(false);
    setVisibilityOpen(false);
    setDeleteOpen(false);
    setConfirming(false);
    setFading(false);
    setAlsoOnRetry(null);
    setAlsoOnBusy(false);
  }

  const { state, reload, markMissing } = detail;
  const ready = state.status === "ready";
  // An imported event changes only for its author (and only «Chi lo vede»).
  const canEdit =
    state.status !== "ready" ||
    !state.link.isImported ||
    state.occurrence.authorMemberId === state.meId;

  const masked = state.status === "masked";

  // After a «Riprova» that worked, the focus goes to the top of the detail.
  // The page «occupato» also takes it once read, unless the person has already
  // put it somewhere («Indietro»).
  useEffect(() => {
    if (!ready && !masked) return;
    const lost =
      !document.activeElement || document.activeElement === document.body;
    if (retried.current || (masked && variant === "page" && lost)) {
      retried.current = false;
      headRef.current?.focus();
    }
  }, [ready, masked, variant]);

  const handleSaved = useCallback(
    async (saved: { id: string; day: string; alsoOnRetry?: AlsoOnRetry }) => {
      onSaved(saved.id, saved.day);
      setAlsoOnRetry(saved.alsoOnRetry ?? null);
      await reload(saved.id, saved.day);
      onChanged?.();
      showToast({ text: m.saved });
    },
    [onSaved, onChanged, reload, showToast],
  );

  /** The same detail, read again after a change that keeps the address. */
  const handleChanged = useCallback(
    async (occurrence: DetailOccurrence) => {
      await reload(occurrence.id, toDayKey(occurrence.startsAt));
      onChanged?.();
      showToast({ text: m.saved });
    },
    [onChanged, reload, showToast],
  );

  const openEdit = () => setEditing({});

  /** Sends «Anche su» again, never the event itself (it is already saved). */
  const retryAlsoOn = async () => {
    if (!alsoOnRetry || alsoOnBusy) return;
    setAlsoOnBusy(true);
    let ok = true;
    for (const call of alsoOnRetry.calls) {
      if (!(await setAlsoOn(createClient(), call.id, call.enabled))) {
        ok = false;
        break;
      }
    }
    setAlsoOnBusy(false);
    if (ok) {
      setAlsoOnRetry(null);
      showToast({ text: m.alsoOnUpdated });
    }
  };

  /** «Sì, confermo»: all the guessed fields are confirmed. */
  const confirmAll = async (occurrence: DetailOccurrence) => {
    if (confirming) return;
    setConfirming(true);
    const ok = await confirmFields(createClient(), occurrence.id);
    if (!ok) {
      setConfirming(false);
      showToast({ text: m.confirmFailed });
      return;
    }
    setFading(true);
  };

  // The box leaves in a fade; then the detail is read again, so the signs go
  // too. The timer covers the browsers that send no `transitionend`.
  const finishConfirm = useCallback(
    async (occurrence: DetailOccurrence) => {
      setFading(false);
      setConfirming(false);
      await reload(occurrence.id, toDayKey(occurrence.startsAt));
      onChanged?.();
      showToast({ text: m.confirmed });
    },
    [onChanged, reload, showToast],
  );
  const finishRef = useRef(finishConfirm);
  useEffect(() => {
    finishRef.current = finishConfirm;
  });
  useEffect(() => {
    if (!fading || state.status !== "ready") return;
    const occurrence = state.occurrence;
    const timer = window.setTimeout(
      () => void finishRef.current(occurrence),
      600,
    );
    return () => window.clearTimeout(timer);
  }, [fading, state]);

  const remove = (
    occurrence: DetailOccurrence,
    scope: "this" | "following",
  ) => {
    const toastScope =
      occurrence.recurrence === "none"
        ? "all"
        : scope === "this"
          ? "one"
          : "following";
    startDeletion({
      occurrence,
      scope,
      text: deletedText(
        toastScope,
        occurrence.title,
        toDayKey(occurrence.startsAt),
        isFirstOccurrence(occurrence),
        now,
      ),
      showToast,
      hideToast,
    });
    onDeleted(occurrence);
  };

  const page = variant === "page";

  // While the event is read the word is there but off, as in the bar.
  const modifyLink =
    page && wide && (state.status === "loading" || (ready && canEdit)) ? (
      <Button
        variant="link"
        icon="pencil"
        className="impegno__modifica"
        inactive={!ready}
        onClick={ready ? openEdit : undefined}
      >
        {it.edit}
      </Button>
    ) : null;

  const body = (
    <>
      {page && (state.status === "loading" || (ready && canEdit)) ? (
        <BarAction
          icon="pencil"
          label={it.edit}
          text={it.edit}
          inactive={!ready}
          onClick={openEdit}
        />
      ) : null}

      {state.status === "loading" ? (
        <>
          {modifyLink}
          <DetailSkeleton />
        </>
      ) : null}

      {state.status === "error" ? (
        <PageError
          headingLevel={page ? 1 : 3}
          retrying={detail.retrying}
          onRetry={() => {
            retried.current = true;
            detail.retry();
          }}
          exit={page ? { label: m.backToday, href: "/oggi" } : undefined}
        />
      ) : null}

      {state.status === "missing" ? (
        <PageError
          headingLevel={page ? 1 : 3}
          icon="calendar"
          quietIcon
          title={m.goneTitle}
          text={m.goneText}
          action={{ label: m.goneAction, href: "/calendario" }}
        />
      ) : null}

      {state.status === "masked" && page ? (
        <MaskedEventPage
          headRef={setHead}
          startsAt={state.startsAt}
          endsAt={state.endsAt}
          authorName={state.authorName}
        />
      ) : null}

      {state.status === "masked" && !page ? (
        <div className="impegno" data-testid="impegno-occupato-pannello">
          <p ref={setHead} className="t-corpo t-secondario" tabIndex={-1}>
            {panelDay(toDayKey(state.startsAt), now)}
          </p>
          <MaskedEventContent
            startsAt={state.startsAt}
            endsAt={state.endsAt}
            authorName={state.authorName}
          />
        </div>
      ) : null}

      {state.status === "ready" ? (
        <DetailBody
          variant={variant}
          headRef={setHead}
          occurrence={state.occurrence}
          members={state.members}
          meId={state.meId}
          link={state.link}
          now={now}
          modifyLink={modifyLink}
          alsoOnRetry={alsoOnRetry}
          alsoOnBusy={alsoOnBusy}
          onAlsoOnRetry={() => void retryAlsoOn()}
          confirming={confirming}
          fading={fading}
          onConfirm={() => void confirmAll(state.occurrence)}
          onFadeEnd={() => void finishRef.current(state.occurrence)}
          onEdit={(focusOn) => setEditing({ focusOn })}
          onRides={() => setRidesOpen(true)}
          // On a repeating event the sheet asks which times change and saves
          // with `update_event_visibility`, which leaves the exceptions alone (#833).
          onVisibility={() => setVisibilityOpen(true)}
          onRemove={() => setDeleteOpen(true)}
        />
      ) : null}

      {state.status === "ready" ? (
        <>
          <EditEventSheet
            open={editing !== null && canEdit}
            onClose={() => setEditing(null)}
            occurrence={state.occurrence}
            members={state.members}
            meId={state.meId}
            link={state.link}
            alsoOnTarget={state.alsoOnTarget}
            now={now}
            focusOn={editing?.focusOn}
            onSaved={handleSaved}
            onMissing={markMissing}
          />
          <RidesSheet
            open={ridesOpen}
            onClose={() => setRidesOpen(false)}
            occurrence={state.occurrence}
            members={state.members}
            onSaved={() => handleChanged(state.occurrence)}
            onMissing={markMissing}
          />
          <VisibilitySheet
            open={visibilityOpen}
            onClose={() => setVisibilityOpen(false)}
            occurrence={state.occurrence}
            members={state.members}
            meId={state.meId}
            imported={state.link.isImported}
            onSaved={handleSaved}
            onMissing={markMissing}
          />
          <ConfirmDialog
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            phoneSheet={state.occurrence.recurrence !== "none"}
            title={t(m.deleteTitle, { title: state.occurrence.title })}
            text={deleteText(state.occurrence, state.members, state.meId, now)}
            actions={
              state.occurrence.recurrence === "none"
                ? [
                    {
                      label: m.deleteOne,
                      variant: "pericolo-pieno",
                      onClick: () => remove(state.occurrence, "this"),
                    },
                  ]
                : [
                    {
                      label: onlyDayLabel(state.occurrence),
                      variant: "secondary",
                      onClick: () => remove(state.occurrence, "this"),
                    },
                    {
                      label: m.deleteAllNext,
                      variant: "pericolo-pieno",
                      onClick: () => remove(state.occurrence, "following"),
                    },
                  ]
            }
            data-testid="impegno-dialogo-elimina"
          />
        </>
      ) : null}
    </>
  );

  if (!children) return body;

  const reading = state.status === "loading";
  return children({
    title:
      state.status === "ready"
        ? state.occurrence.title
        : state.status === "masked"
          ? maskedTitle(state.authorName)
          : null,
    body,
    edit: reading || (ready && canEdit) ? { ready, open: openEdit } : null,
    remove:
      reading || (state.status === "ready" && !state.link.isImported)
        ? { ready, open: () => setDeleteOpen(true) }
        : null,
  });
}

function DetailBody({
  variant,
  headRef,
  occurrence,
  members,
  meId,
  link,
  now,
  modifyLink,
  alsoOnRetry,
  alsoOnBusy,
  onAlsoOnRetry,
  confirming,
  fading,
  onConfirm,
  onFadeEnd,
  onEdit,
  onRides,
  onVisibility,
  onRemove,
}: {
  variant: EventDetailVariant;
  headRef: (node: HTMLElement | null) => void;
  occurrence: DetailOccurrence;
  members: ReadonlyArray<EventMember>;
  meId: string;
  link: EventCalendarLink;
  now: Date;
  modifyLink: ReactNode;
  alsoOnRetry: AlsoOnRetry | null;
  alsoOnBusy: boolean;
  onAlsoOnRetry: () => void;
  confirming: boolean;
  fading: boolean;
  onConfirm: () => void;
  onFadeEnd: () => void;
  onEdit: (focusOn: EditFocus) => void;
  onRides: () => void;
  onVisibility: () => void;
  onRemove: () => void;
}) {
  const panel = variant === "panel";
  // In the panel the title of the event is an h2: its sections are under it.
  const SectionHeading = panel ? "h3" : "h2";
  const startKey = toDayKey(occurrence.startsAt);
  const isAuthor = occurrence.authorMemberId === meId;
  const unverified = occurrence.unverifiedFields;
  const sentence = verifySentence(unverified);
  const who = whoText(occurrence, members);
  const escort = byIds(members, [occurrence.escortMemberId])[0];
  const pickup = byIds(members, [occurrence.pickupMemberId])[0];
  const author = members.find(
    (member) => member.id === occurrence.authorMemberId,
  );
  const rides = showRides(occurrence, members, link);
  const mayChangeRides = canChangeRides(occurrence, meId, link);
  const repeat = repeatText(occurrence, now);
  const reminder = reminderText(occurrence, members, meId);
  const seen = othersSeeNames(occurrence, members, meId);
  const mark = (value: string) => t(m.verifyMark, { value });
  const place = occurrence.location;

  const rideRow = (
    label: string,
    person: EventMember | undefined,
    undecided: boolean,
    name: string,
    testId: string,
  ) => (
    <Row
      label={label}
      value={undecided ? m.undecided : person ? person.name : m.nobody}
      people={!undecided && person ? [person] : undefined}
      action={
        mayChangeRides
          ? { kind: "button", label: it.change, name, onClick: onRides }
          : undefined
      }
      testId={testId}
    />
  );

  return (
    <div className="impegno" data-testid="impegno-dettaglio">
      {modifyLink}
      {panel ? (
        <p ref={headRef} className="t-corpo t-secondario" tabIndex={-1}>
          {panelDay(startKey, now)}
        </p>
      ) : (
        <>
          <h1 ref={headRef} className="impegno__titolo" tabIndex={-1}>
            {occurrence.title}
          </h1>
          <p className="impegno__quando">{whenText(occurrence, now)}</p>
        </>
      )}

      {alsoOnRetry ? (
        <Alert
          variant="errore"
          data-testid="anche-su-errore"
          action={
            <Button
              variant="tenue"
              small
              loading={alsoOnBusy}
              onClick={onAlsoOnRetry}
            >
              {it.retry}
            </Button>
          }
        >
          {t(m.alsoOnRetryFailed, { provider: alsoOnRetry.providerLabel })}
        </Alert>
      ) : null}

      {sentence !== null ? (
        <div
          className={
            fading
              ? "verifica-impegno verifica-impegno--uscita"
              : "verifica-impegno"
          }
          onTransitionEnd={fading ? onFadeEnd : undefined}
          data-testid="impegno-da-verificare"
        >
          <Icon name="circle-help" />
          <p className="verifica-impegno__testo">
            {sentence}{" "}
            <button
              type="button"
              className="verifica-impegno__conferma"
              aria-busy={confirming || undefined}
              onClick={confirming ? undefined : onConfirm}
            >
              {m.verifyConfirm}
            </button>
          </p>
        </div>
      ) : null}

      {rides ? (
        <>
          <SectionHeading className="impegno__sezione">
            {m.sectionRides}
          </SectionHeading>
          <ul className="impegno__righe">
            {rideRow(
              m.rowCarry,
              escort,
              occurrence.escortUndecided,
              m.changeCarry,
              "impegno-riga-porta",
            )}
            {rideRow(
              m.rowPickup,
              pickup,
              occurrence.pickupUndecided,
              m.changePickup,
              "impegno-riga-riprende",
            )}
          </ul>
        </>
      ) : null}

      <SectionHeading className="impegno__sezione">
        {m.sectionDetails}
      </SectionHeading>
      <ul className="impegno__righe">
        {panel ? (
          <Row
            label={m.rowWhen}
            value={panelWhen(occurrence, now)}
            testId="impegno-riga-quando"
          />
        ) : null}
        {unverified.includes("day") ? (
          <Row
            label={m.rowDay}
            value={mark(formatDayHeading(startKey, now))}
            action={{
              kind: "button",
              label: it.change,
              name: m.changeDay,
              onClick: () => onEdit("day"),
            }}
            testId="impegno-riga-giorno"
          />
        ) : null}
        {unverified.includes("time") ? (
          <Row
            label={m.rowTime}
            value={mark(formatTime(occurrence.startsAt))}
            action={{
              kind: "button",
              label: it.change,
              name: m.changeTime,
              onClick: () => onEdit("from"),
            }}
            testId="impegno-riga-ora"
          />
        ) : null}
        {who.people.length > 0 ? (
          <Row
            label={m.rowWho}
            value={unverified.includes("members") ? mark(who.text) : who.text}
            people={who.people}
            action={
              unverified.includes("members")
                ? {
                    kind: "button",
                    label: it.change,
                    name: m.changeWho,
                    onClick: () => onEdit("people"),
                  }
                : undefined
            }
            testId="impegno-riga-per-chi"
          />
        ) : null}
        {place ? (
          <Row
            label={m.rowWhere}
            value={unverified.includes("location") ? mark(place) : place}
            action={
              unverified.includes("location")
                ? {
                    kind: "button",
                    label: it.change,
                    name: m.changePlace,
                    onClick: () => onEdit("place"),
                  }
                : isHttpsAddress(place)
                  ? {
                      kind: "link",
                      label: m.openLink,
                      name: m.openLinkName,
                      href: place,
                    }
                  : {
                      kind: "link",
                      label: m.directions,
                      name: t(m.directionsFor, { place }),
                      href: mapsUrl(place),
                    }
            }
            testId="impegno-riga-dove"
          />
        ) : null}
        {occurrence.notes ? (
          <Row
            label={m.rowNote}
            value={occurrence.notes}
            note
            testId="impegno-riga-nota"
          />
        ) : null}
        <Row
          label={m.rowVisibility}
          value={visibilityText(occurrence, members, meId)}
          // The author changes it here when it is not «Tutti in casa» (cb1-04,
          // an imported event too); from «Tutti in casa» it goes with «Modifica».
          action={
            isAuthor &&
            (occurrence.visibility !== "household" || link.isImported)
              ? {
                  kind: "button",
                  label: it.change,
                  name: m.changeVisibility,
                  onClick: onVisibility,
                }
              : undefined
          }
          testId="impegno-riga-chi-lo-vede"
        />
        {repeat ? (
          <Row
            label={m.rowRepeat}
            value={repeat}
            testId="impegno-riga-ripete"
          />
        ) : null}
        {reminder ? (
          <Row
            label={m.rowReminder}
            value={reminder}
            testId="impegno-riga-avviso"
          />
        ) : null}
        {link.isImported && link.providerLabel ? (
          <Row
            label={m.rowOrigin}
            value={
              <>
                <SourceLabel label={link.providerLabel} />
                {link.calendarName ? ` ${link.calendarName}` : null}
              </>
            }
            testId="impegno-riga-origine"
          />
        ) : null}
      </ul>

      {seen !== null && author ? (
        <>
          <SectionHeading className="impegno__sezione">
            {m.othersSee}
          </SectionHeading>
          <div className="impegno__anteprima" data-testid="impegno-anteprima">
            <div className="riga-impegno riga-impegno--occupato">
              <span className="riga-impegno__ora">
                {formatTime(occurrence.startsAt)}
              </span>
              <span className="riga-impegno__testo">
                <span className="riga-impegno__titolo">
                  {maskedTitle(author.name)} <Icon name="lock" size="s" />
                </span>
                <span className="riga-impegno__seconda">
                  {t(m.othersSeeUntil, { time: formatTime(occurrence.endsAt) })}
                </span>
              </span>
              <AvatarStack
                people={[{ name: author.name, color: author.color }]}
              />
            </div>
          </div>
          <p className="impegno__didascalia">{othersSeeText(seen)}</p>
        </>
      ) : null}

      {!panel && !link.isImported ? (
        <Button
          variant="pericolo"
          className="impegno__elimina"
          onClick={onRemove}
          data-testid="impegno-elimina"
        >
          {m.remove}
        </Button>
      ) : null}
    </div>
  );
}
