"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { notifyListsChanged } from "@/components/aggiungi/coordination";
import { it as addIt } from "@/components/aggiungi/messages/it";
import { loadPeople, type NestPerson } from "@/components/aggiungi/people";
import { deleteConsequence } from "@/components/aggiungi/texts";
import { DetailSkeleton } from "@/components/impegni/DetailSkeleton";
import { BarAction } from "@/components/ui/AppFrame/BarAction";
import { Button } from "@/components/ui/Button/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog/ConfirmDialog";
import { cx } from "@/components/ui/cx";
import { ValueRow } from "@/components/ui/List/List";
import { NextDueBox } from "@/components/ui/NextDueBox/NextDueBox";
import { useMediaQuery } from "@/components/ui/overlay";
import { PageError } from "@/components/ui/PageError/PageError";
import { PageFooter } from "@/components/ui/PageFooter/PageFooter";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { daysUntilDay, formatFieldDay, toDayKey } from "@/lib/datetime";
import {
  detailWhenText,
  nextDueDay,
  nextDueWhy,
  reminderText,
  repeatText,
  shortDay,
} from "@/lib/deadline-recurrence";
import { formatList, t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import {
  completeDeadline,
  deleteDeadline,
  readDeadline,
  undoCompleteDeadline,
  updateDeadline,
  type DeadlineRecord,
} from "./data";
import { chosenPeople, DeadlineSheet, PeopleAvatars } from "./DeadlineSheet";
import { forgetOpenedDeadline, rememberOpenedDeadline } from "./last-opened";
import { PickSheet, type Pick } from "./PickSheet";

const text = it.deadlines;

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "missing" }
  | {
      status: "ready";
      record: DeadlineRecord;
      people: NestPerson[];
      meId: string | null;
    };

async function readPage(id: string): Promise<State> {
  const [deadline, people] = await Promise.all([
    readDeadline(id),
    loadPeople(),
  ]);
  if (deadline.status === "gone") return { status: "missing" };
  if (deadline.status === "failed" || people.status === "error") {
    return { status: "error" };
  }
  return {
    status: "ready",
    record: deadline.record,
    people: people.people,
    meId: people.meId,
  };
}

/** The id in `/casa/scadenze/<id>`, or null for any other address. */
function idFromPath(pathname: string): string | null {
  return /^\/casa\/scadenze\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null;
}

/**
 * The page of one deadline (A9, #542): what is due and when, «Cambia» for the
 * reminders and the people, «Modifica», «Elimina» and, when it repeats,
 * «Segna come sistemata», which only proposes the next date: nothing is
 * written before «Conferma la prossima».
 */
export function DeadlinePage({ deadlineId }: { deadlineId: string }) {
  // With a sheet open over the page the address is not the page's: keep the
  // last id read from its own address.
  const pathname = usePathname();
  const addressId = idFromPath(pathname);
  const [id, setId] = useState(addressId ?? deadlineId);
  if (addressId !== null && addressId !== id) setId(addressId);

  const router = useRouter();
  const { showToast } = useToast();
  // From 1024 px the bar has no action: the page has its own «Modifica».
  const wide = useMediaQuery("(min-width: 1024px) and (min-height: 600px)");
  const [state, setState] = useState<State>({ status: "loading" });
  const [retrying, setRetrying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState<Pick | null>(null);
  const [removing, setRemoving] = useState(false);
  // «La prossima»: the proposed day, or null while the box is not there
  const [next, setNext] = useState<{ day: string; why: string } | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const busyRef = useRef(false);
  const mainRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const markRef = useRef<HTMLButtonElement>(null);
  const focusTarget = useRef<"box" | "mark" | "title" | null>(null);

  const show = useCallback((read: State) => {
    // A failed second reading leaves what is on screen.
    setState((before) =>
      read.status === "error" && before.status === "ready" ? before : read,
    );
    setRetrying(false);
  }, []);
  const reload = () => void readPage(id).then(show);

  useEffect(() => {
    rememberOpenedDeadline(id);
    void readPage(id).then(show);
  }, [id, show]);

  // The focus asked for by an action, once what it points at is on screen.
  useEffect(() => {
    const target = focusTarget.current;
    if (!target) return;
    const element =
      target === "box"
        ? headingRef.current
        : target === "mark"
          ? markRef.current
          : state.status === "ready"
            ? mainRef.current?.querySelector<HTMLElement>("h1")
            : null;
    if (!element) return;
    focusTarget.current = null;
    element.focus();
    // With large text the focus alone can leave the title of «La prossima»
    // behind the sticky foot of the page (#1091).
    const foot = mainRef.current?.querySelector(".piede-pagina");
    if (
      target === "box" &&
      foot &&
      element.getBoundingClientRect().bottom > foot.getBoundingClientRect().top
    ) {
      element.scrollIntoView({ block: "center" });
    }
  });

  const missing = () => {
    notifyListsChanged("deadlines");
    setNext(null);
    setState({ status: "missing" });
  };

  const setDueDate = (dueDate: string) => {
    setState((before) =>
      before.status === "ready"
        ? { ...before, record: { ...before.record, dueDate } }
        : before,
    );
    notifyListsChanged("deadlines");
  };

  const closeBox = () => {
    setNext(null);
    setChoosing(false);
  };

  const markDone = (record: DeadlineRecord) => {
    const today = toDayKey(new Date());
    const day = nextDueDay(record.recurrence, record.intervalDays, today);
    if (!day) return;
    setNext({
      day,
      why: nextDueWhy(record.recurrence, record.intervalDays, today),
    });
    focusTarget.current = "box";
  };

  const confirmNext = async (day: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setConfirming(true);
    const done = await completeDeadline(id, day);
    busyRef.current = false;
    setConfirming(false);
    if (done.status === "failed") {
      // Gone in the meantime is not a failed save.
      if ((await readDeadline(id)).status === "gone") missing();
      else showToast({ text: text.saveFailed, icon: null });
      return;
    }
    closeBox();
    setDueDate(day);
    focusTarget.current = "mark";
    showToast({
      text: t(text.toastDone, { day: shortDay(day, new Date()) }),
      onUndo: () => {
        void (async () => {
          const undone = await undoCompleteDeadline(id, done.previous);
          if (undone === "ok") setDueDate(done.previous);
          else {
            showToast({
              text: t(text.toastUndoFailed, {
                day: shortDay(day, new Date()),
              }),
              icon: null,
            });
          }
        })();
      },
    });
  };

  const savePick = async (record: DeadlineRecord, pick: Pick) => {
    const values: DeadlineRecord = {
      ...record,
      ...(pick.kind === "reminder" ? { reminders: pick.value } : null),
      ...(pick.kind === "to" ? { assigneeIds: pick.value } : null),
    };
    const result = await updateDeadline(record.id, values);
    if (result === "failed") return false;
    if (result === "gone") {
      missing();
      return true;
    }
    setState((before) =>
      before.status === "ready" ? { ...before, record: values } : before,
    );
    notifyListsChanged("deadlines");
    showToast({ text: text.toastSaved });
    return true;
  };

  const remove = async (record: DeadlineRecord) => {
    if ((await deleteDeadline(record.id)) === "failed") return false;
    forgetOpenedDeadline();
    notifyListsChanged("deadlines");
    showToast({ text: t(text.toastRemoved, { title: record.title }) });
    router.replace("/casa/scadenze");
    return true;
  };

  const ready = state.status === "ready" ? state : null;
  const repeats = ready !== null && ready.record.recurrence !== "none";

  let content = null;
  if (state.status === "loading") {
    content = <DetailSkeleton />;
  } else if (state.status === "error") {
    content = (
      <PageError
        headingLevel={1}
        retrying={retrying}
        onRetry={() => {
          setRetrying(true);
          focusTarget.current = "title";
          reload();
        }}
        exit={{ label: it.impegno.backToday, href: "/oggi" }}
      />
    );
  } else if (state.status === "missing") {
    content = (
      <PageError
        headingLevel={1}
        icon="alarm-clock"
        quietIcon
        title={text.goneTitle}
        text={text.goneText}
        action={{ label: text.backToList, href: "/casa/scadenze" }}
      />
    );
  } else {
    const { record, people } = state;
    const now = new Date();
    const overdue = daysUntilDay(record.dueDate, now) < 0;
    const chosen = chosenPeople(people, record.assigneeIds);
    const about = people.find((person) => person.id === record.forMemberId);
    content = (
      <div className="impegno" data-testid="scadenza-dettaglio">
        {wide ? (
          <Button
            variant="link"
            icon="pencil"
            className="impegno__modifica"
            aria-haspopup="dialog"
            onClick={() => setEditing(true)}
          >
            {it.edit}
          </Button>
        ) : null}
        <h1 className="impegno__titolo" tabIndex={-1}>
          {record.title}
        </h1>
        <p className="impegno__quando">
          {formatFieldDay(record.dueDate, toDayKey(now))} ·{" "}
          <span className={cx(overdue && "impegno__quando-allerta")}>
            {detailWhenText(record.dueDate, now)}
          </span>
        </p>
        <ul className="impegno__righe">
          <ValueRow
            label={text.rowReminder}
            value={reminderText(record.reminders)}
            action="change"
            popup
            onEdit={() =>
              setPicking({ kind: "reminder", value: record.reminders })
            }
          />
          {record.isPrivate ? (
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
                setPicking({ kind: "to", value: record.assigneeIds })
              }
            />
          )}
          {about ? (
            <ValueRow
              label={text.rowAbout}
              value={about.name}
              leading={<PeopleAvatars people={[about]} />}
            />
          ) : null}
          {record.recurrence !== "none" ? (
            <ValueRow
              label={text.rowBack}
              value={repeatText(record.recurrence, record.intervalDays)}
            />
          ) : null}
          {record.note ? (
            <ValueRow label={text.rowNote} value={record.note} note />
          ) : null}
        </ul>
        {next ? (
          <NextDueBox
            day={next.day}
            why={next.why}
            todayKey={toDayKey(now)}
            headingRef={headingRef}
            onChange={(day) => setNext({ day, why: text.nextChosen })}
            onEditingChange={setChoosing}
          />
        ) : null}
        <Button
          variant="pericolo"
          className="impegno__elimina"
          aria-haspopup="dialog"
          onClick={() => setRemoving(true)}
        >
          {text.remove}
        </Button>
      </div>
    );
  }

  return (
    <main
      ref={mainRef}
      id="contenuto"
      tabIndex={-1}
      className={cx(
        "pagina pagina--impegno pagina--scadenza pagina-desktop pagina-desktop--centrata",
        repeats && "pagina--con-piede",
      )}
    >
      {ready ? (
        <BarAction
          icon="pencil"
          label={it.edit}
          text={it.edit}
          aria-haspopup="dialog"
          onClick={() => setEditing(true)}
        />
      ) : null}

      {content}

      {ready && repeats ? (
        next ? (
          <PageFooter two>
            <Button
              variant="secondary"
              full
              disabled={confirming}
              onClick={() => {
                closeBox();
                focusTarget.current = "mark";
              }}
            >
              {it.cancel}
            </Button>
            <Button
              full
              loading={confirming}
              inactive={choosing}
              onClick={() => void confirmNext(next.day)}
            >
              {text.confirmNext}
            </Button>
          </PageFooter>
        ) : (
          <PageFooter>
            <Button
              full
              buttonRef={markRef}
              onClick={() => markDone(ready.record)}
            >
              {text.markDone}
            </Button>
          </PageFooter>
        )
      ) : null}

      {editing && ready ? (
        <DeadlineSheet
          editId={id}
          onClose={() => setEditing(false)}
          onSaved={() => {
            closeBox();
            reload();
          }}
          onGone={missing}
        />
      ) : null}
      {picking && ready ? (
        <PickSheet
          initial={picking}
          people={ready.people}
          actionLabel={text.save}
          onConfirm={(pick) => savePick(ready.record, pick)}
          onClose={() => setPicking(null)}
        />
      ) : null}
      {ready ? (
        <ConfirmDialog
          open={removing}
          onClose={() => setRemoving(false)}
          title={t(addIt.things.deleteTitle, { title: ready.record.title })}
          text={deleteConsequence("scadenza", ready.record.isPrivate)}
          actions={[
            {
              label: text.remove,
              variant: "pericolo-pieno",
              onClick: () => remove(ready.record),
            },
          ]}
          errorText={text.removeFailed}
          data-testid="scadenza-elimina-dialogo"
        />
      ) : null}
    </main>
  );
}
