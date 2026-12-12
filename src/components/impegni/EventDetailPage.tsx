"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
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
import {
  formatTime,
  isValidDayKey,
  startOfDay,
  toDayKey,
} from "@/lib/datetime";
import { eventHref, type EventCalendarLink } from "@/lib/household-events";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import { SourceLabel } from "@/components/calendario/SourceLabel";
import type { EventMember } from "@/components/evento-modulo/model";
import { setAlsoOn, type AlsoOnRetry } from "./also-on";
import { startDeletion } from "./deletion";
import { DetailSkeleton } from "./DetailSkeleton";
import {
  byIds,
  canChangeRides,
  deletedText,
  deleteText,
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
import {
  calendarHref,
  formatDayHeading,
  isFirstOccurrence,
  mapsUrl,
} from "./model";
import type { DetailOccurrence } from "./occurrence";
import { RidesSheet } from "./RidesSheet";
import { confirmFields } from "./save";
import { useEventDetail } from "./useEventDetail";
import { VisibilitySheet } from "./VisibilitySheet";

const m = it.impegno;

/** The id in `/impegni/<id>`, or null for any other address. */
function idFromPath(pathname: string): string | null {
  const match = /^\/impegni\/([^/]+)\/?$/.exec(pathname);
  return match?.[1] ?? null;
}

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

/**
 * Dettaglio impegno (A3 #536): everything about one occurrence of an event,
 * and the way to change, edit or delete it. The event is read in the browser
 * after the server has checked session and Nest, so loading and errors are the
 * page's own and the server HTML carries nothing of the event.
 */
export function EventDetailPage({
  eventId: firstEventId,
  day: firstDay,
}: {
  eventId: string;
  /** `giorno` of the address, if valid */
  day: string | null;
}) {
  // What the page shows is what the address says now, not the props: a save
  // changes the address with `history.replaceState`, and coming back with
  // «Indietro» the router restores the props it had before the save.
  const pathname = usePathname();
  const queryDay = useSearchParams().get("giorno");
  // With a sheet open over the page (Add, search) the address is not the
  // page's: keep the last id and day read from its own address.
  const [shown, setShown] = useState({
    eventId: idFromPath(pathname) ?? firstEventId,
    day:
      queryDay === null ? firstDay : isValidDayKey(queryDay) ? queryDay : null,
  });
  const addressId = idFromPath(pathname);
  if (addressId !== null) {
    const addressDay =
      queryDay === null ? firstDay : isValidDayKey(queryDay) ? queryDay : null;
    if (shown.eventId !== addressId || shown.day !== addressDay) {
      setShown({ eventId: addressId, day: addressDay });
    }
  }
  const { eventId, day } = shown;
  const detail = useEventDetail(eventId, day);
  const { showToast, hideToast } = useToast();
  const router = useRouter();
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
  const mainRef = useRef<HTMLElement>(null);
  const retried = useRef(false);

  const { state, reload, markMissing } = detail;
  const ready = state.status === "ready";
  // An imported event changes only for its author (and only «Chi lo vede»).
  const canEdit =
    state.status !== "ready" ||
    !state.link.isImported ||
    state.occurrence.authorMemberId === state.meId;

  // After a «Riprova» that worked, the focus goes to the title.
  useEffect(() => {
    if (ready && retried.current) {
      retried.current = false;
      mainRef.current?.querySelector<HTMLElement>("h1")?.focus();
    }
  }, [ready]);

  const handleSaved = useCallback(
    async (saved: { id: string; day: string; alsoOnRetry?: AlsoOnRetry }) => {
      // Same page, new address: no new entry in the history.
      window.history.replaceState(
        null,
        "",
        eventHref(saved.id, startOfDay(saved.day)),
      );
      setAlsoOnRetry(saved.alsoOnRetry ?? null);
      await reload(saved.id, saved.day);
      showToast({ text: m.saved });
    },
    [reload, showToast],
  );

  /** The same page, read again after a change that keeps the address. */
  const handleChanged = useCallback(
    async (occurrence: DetailOccurrence) => {
      await reload(occurrence.id, toDayKey(occurrence.startsAt));
      showToast({ text: m.saved });
    },
    [reload, showToast],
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
      showToast({ text: "Anche su aggiornato" });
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

  // The box leaves in a fade; then the page is read again, so the signs go
  // too. The timer covers the browsers that send no `transitionend`.
  const finishConfirm = useCallback(
    async (occurrence: DetailOccurrence) => {
      setFading(false);
      setConfirming(false);
      await reload(occurrence.id, toDayKey(occurrence.startsAt));
      showToast({ text: m.confirmed });
    },
    [reload, showToast],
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
    router.push(calendarHref(occurrence.startsAt));
  };

  // While the event is read the word is there but off, as in the bar.
  const modifyLink =
    wide && (state.status === "loading" || (ready && canEdit)) ? (
      <Button
        variant="link"
        icon="pencil"
        inactive={!ready}
        onClick={ready ? openEdit : undefined}
      >
        {it.edit}
      </Button>
    ) : null;

  return (
    <main
      ref={mainRef}
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--impegno pagina-desktop pagina-desktop--centrata"
    >
      {state.status === "loading" || (ready && canEdit) ? (
        <BarAction
          icon="pencil"
          label={it.edit}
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
          headingLevel={1}
          retrying={detail.retrying}
          onRetry={() => {
            retried.current = true;
            detail.retry();
          }}
          exit={{ label: "Torna a Oggi", href: "/oggi" }}
        />
      ) : null}

      {state.status === "missing" ? (
        <PageError
          headingLevel={1}
          icon="calendar"
          title={m.goneTitle}
          text={m.goneText}
          action={{ label: m.goneAction, href: "/calendario" }}
        />
      ) : null}

      {state.status === "ready" ? (
        <DetailBody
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
          // On a repeating event «update_event» would clear its exceptions and
          // copy the values of this time into the series: «Cambia» opens
          // «Modifica», where the save dialog asks which times (#825 will give
          // a function that changes only who sees it).
          onVisibility={() =>
            state.occurrence.recurrence !== "none" && !state.link.isImported
              ? setEditing({})
              : setVisibilityOpen(true)
          }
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
    </main>
  );
}

function DetailBody({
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
      <h1 className="impegno__titolo" tabIndex={-1}>
        {occurrence.title}
      </h1>
      <p className="impegno__quando">{whenText(occurrence, now)}</p>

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
          {`Le modifiche sono salvate, ma non siamo riusciti a mandarle a ${alsoOnRetry.providerLabel}. Controlla la connessione e riprova.`}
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
          <h2 className="impegno__sezione">{m.sectionRides}</h2>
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

      <h2 className="impegno__sezione">{m.sectionDetails}</h2>
      <ul className="impegno__righe">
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
          <h2 className="impegno__sezione">{m.othersSee}</h2>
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

      {!link.isImported ? (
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
