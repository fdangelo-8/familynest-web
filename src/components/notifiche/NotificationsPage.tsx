"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { PageError } from "@/components/ui/PageError/PageError";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { useShellLayout } from "@/lib/breakpoints";
import { formatTime, toDayKey } from "@/lib/datetime";
import { it } from "@/lib/i18n/messages/it";
import { plural, t } from "@/lib/i18n/translate";
import {
  snoozeChildBirthdayAlert,
  type NotificationFailure,
} from "@/lib/notifications";
import {
  completeDeadline,
  completeRecurring,
  completeTodo,
  type ActionResult,
} from "./data";
import {
  buildHomeRows,
  buildSummaryRows,
  buildTurnRows,
  type TurnRow,
} from "./model";
import { HomeRowItem, TurnRowItem } from "./NotificationRow";
import { NotificationsLoading } from "./NotificationsLoading";
import { PageHeader } from "./PageHeader";
import { Summary } from "./Summary";
import { useNotifications } from "./useNotifications";

const text = it.notifiche;
const TURN_HEADING = "notifiche-tocca";
const HOME_HEADING = "notifiche-casa";

/** The notice under «Tocca a te». */
type Notice = { text: string; icon: "wifi-off" | "circle-alert" };

/** Where the focus goes after a change (the element it was on may be gone). */
type FocusTarget =
  | { type: "row"; index: number }
  /** The title of what follows «Tocca a te», when it has no rows left */
  | { type: "after" }
  | { type: "notice" }
  | { type: "summary" };

const failureIcon = (failure: NotificationFailure): Notice["icon"] =>
  failure === "network" ? "wifi-off" : "circle-alert";

const withId = (set: ReadonlySet<string>, id: string, present: boolean) => {
  const next = new Set(set);
  if (present) next.add(id);
  else next.delete(id);
  return next;
};

/** The words of each thing the buttons can do. */
const WORDS = {
  recurring: {
    toast: text.toastRecurring,
    already: text.alreadyRecurring,
    gone: text.goneRecurring,
    network: text.failFeminineNetwork,
    server: text.failFeminineServer,
  },
  deadline: {
    toast: text.toastDeadline,
    already: text.alreadyDeadline,
    gone: text.goneDeadline,
    network: text.failFeminineNetwork,
    server: text.failFeminineServer,
  },
  todo: {
    toast: text.toastTodo,
    already: text.alreadyTodo,
    gone: text.goneTodo,
    network: text.failMasculineNetwork,
    server: text.failMasculineServer,
  },
} as const;

/**
 * `/notifiche` (A10, #543): what changed at home since this morning, what
 * waits for the reader, and the things to know of the last 30 days.
 */
export function NotificationsPage() {
  const {
    status,
    loaded,
    newIds,
    online,
    retry,
    retrying,
    retrySummary,
    summaryRetrying,
    markAll,
    marking,
    allMarked,
    markFailure,
    announcement,
    getClient,
  } = useNotifications();
  const { showToast } = useToast();
  const computer = useShellLayout() !== "telefono";
  const mainRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement | null>(null);
  const summaryTitleRef = useRef<HTMLHeadingElement>(null);

  // By id of the notification, never shown: rows whose action worked (or that
  // are gone), rows fading out and actions running.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState<ReadonlyMap<string, FocusTarget>>(
    new Map(),
  );
  const fading = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(new Set<string>());
  const [snoozed, setSnoozed] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<Notice | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);

  const turnRows = useMemo(
    () =>
      loaded
        ? buildTurnRows({
            notifications: loaded.notifications,
            now: loaded.now,
          }).filter((row) => !removed.has(row.notificationId))
        : [],
    [loaded, removed],
  );
  const homeRows = useMemo(
    () =>
      loaded
        ? buildHomeRows({
            notifications: loaded.notifications,
            members: loaded.context.members,
            meId: loaded.context.meId,
            now: loaded.now,
          })
        : [],
    [loaded],
  );
  const summaryRows = useMemo(
    () =>
      loaded?.summary.kind === "ready"
        ? buildSummaryRows({
            notifications: loaded.notifications,
            members: loaded.context.members,
            meId: loaded.context.meId,
            now: loaded.now,
            data: loaded.summary.data,
          })
        : [],
    [loaded],
  );

  // A row fades out, then it is taken away.
  useLayoutEffect(() => {
    for (const [id, target] of leaving) {
      if (fading.current.has(id)) continue;
      fading.current.add(id);
      const row = mainRef.current?.querySelector(".notifica--esce");
      const animations = row?.getAnimations() ?? [];
      void Promise.allSettled(animations.map((a) => a.finished)).then(() => {
        // «Annulla» may have come back first.
        if (!fading.current.delete(id)) return;
        setRemoved((current) => withId(current, id, true));
        setLeaving((current) => {
          const next = new Map(current);
          next.delete(id);
          return next;
        });
        setFocusTarget(target);
      });
    }
  }, [leaving]);

  useEffect(() => {
    const root = mainRef.current;
    if (!focusTarget || !root) return;
    let element: HTMLElement | null = null;
    if (focusTarget.type === "notice") element = noticeRef.current;
    else if (focusTarget.type === "summary") element = summaryTitleRef.current;
    else if (focusTarget.type === "row") {
      element = root.querySelector<HTMLElement>(
        `[data-riga="${focusTarget.index}"] .notifica__azioni :is(button, a)`,
      );
    } else {
      element =
        root.querySelector<HTMLElement>(`#${HOME_HEADING}`) ??
        root.querySelector<HTMLElement>(".notifiche-vuoto__titolo") ??
        root;
    }
    element?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  /** Takes a row away; the focus then goes to the next one, or the one before. */
  const leave = (row: TurnRow, then?: FocusTarget) => {
    const at = turnRows.findIndex(
      (other) => other.notificationId === row.notificationId,
    );
    const near = turnRows[at + 1] ?? turnRows[at - 1];
    const target: FocusTarget =
      then ?? (near ? { type: "row", index: near.index } : { type: "after" });
    setLeaving((current) => new Map(current).set(row.notificationId, target));
  };

  const undo = async (
    row: TurnRow,
    write: () => Promise<NotificationFailure | null>,
  ) => {
    const failure = await write();
    if (failure) {
      setNotice({
        text: failure === "network" ? text.undoNetwork : text.undoServer,
        icon: failureIcon(failure),
      });
      return;
    }
    const id = row.notificationId;
    fading.current.delete(id);
    setLeaving((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
    setRemoved((current) => withId(current, id, false));
    setFocusTarget({ type: "row", index: row.index });
  };

  /** «La faccio io», «Fatta», «Fatto». A second tap while it runs does nothing. */
  const markDone = async (row: TurnRow) => {
    const { action, notificationId: id } = row;
    if (!online || !loaded || inFlight.current.has(id)) return;
    let write: Promise<ActionResult>;
    if (action.kind === "recurring") {
      write = completeRecurring(
        getClient(),
        action.todoId,
        // The day of the turn is today: only today's turns are shown.
        toDayKey(loaded.now),
      );
    } else if (action.kind === "deadline") {
      write = completeDeadline(getClient(), action.deadlineId, action.dueDate);
    } else if (action.kind === "todo") {
      write = completeTodo(getClient(), action.todoId);
    } else {
      return;
    }
    const words = WORDS[action.kind];
    inFlight.current.add(id);
    setBusy((current) => withId(current, id, true));
    setNotice(null);
    const result = await write;
    inFlight.current.delete(id);
    setBusy((current) => withId(current, id, false));

    if (result.kind === "done") {
      leave(row);
      showToast({
        text: words.toast,
        emphasis: row.title,
        onUndo: () => void undo(row, result.undo),
      });
    } else if (result.kind === "already") {
      leave(row);
      showToast({ lead: row.title, text: words.already, icon: null });
    } else if (result.kind === "gone") {
      setNotice({ text: words.gone, icon: "circle-alert" });
      leave(row, { type: "notice" });
    } else {
      // The button is still there with the focus on it.
      setNotice({
        text: t(words[result.failure], { title: row.title }),
        icon: failureIcon(result.failure),
      });
    }
  };

  /** «Dopo». A second tap while it runs does nothing; offline it does nothing. */
  const snooze = async (row: TurnRow) => {
    const id = row.notificationId;
    if (!online || inFlight.current.has(id)) return;
    inFlight.current.add(id);
    setBusy((current) => withId(current, id, true));
    setNotice(null);
    const result = await snoozeChildBirthdayAlert(id, getClient());
    inFlight.current.delete(id);
    setBusy((current) => withId(current, id, false));

    if (result === "ok") {
      setSnoozed((current) => withId(current, id, true));
      setFocusTarget({ type: "row", index: row.index });
      showToast({ text: text.snoozed, icon: null });
    } else if (result === "not_snoozable") {
      setSnoozed((current) => withId(current, id, true));
      setNotice({ text: text.snoozeGone, icon: "circle-alert" });
      setFocusTarget({ type: "notice" });
    } else {
      // «Dopo» is still there with the focus on it.
      setNotice({
        text: result === "network" ? text.snoozeNetwork : text.snoozeServer,
        icon: failureIcon(result),
      });
    }
  };

  if (status === "loading") return <NotificationsLoading />;

  const mainClass = "pagina pagina-desktop pagina-desktop--centrata";

  if (status === "error" || !loaded) {
    return (
      <main id="contenuto" tabIndex={-1} className={mainClass}>
        <div className="notifiche">
          <PageHeader />
          <PageError
            headingLevel={2}
            retrying={retrying}
            onRetry={retry}
            exit={{ label: text.errorExit, href: "/oggi" }}
          />
        </div>
      </main>
    );
  }

  const unreadHome = homeRows.filter((row) =>
    newIds.has(row.notificationId),
  ).length;
  const empty =
    turnRows.length === 0 && homeRows.length === 0 && summaryRows.length === 0;
  const unread = plural(text.homeUnread, unreadHome);

  return (
    <main id="contenuto" tabIndex={-1} className={mainClass} ref={mainRef}>
      <div className="notifiche">
        <PageHeader />
        {!online ? (
          <Alert variant="offline" data-testid="avviso-offline">
            {t(text.offline, { time: formatTime(loaded.now) })}
          </Alert>
        ) : null}
        {loaded.summary.kind === "error" ? (
          <Alert
            variant="errore"
            action={
              <Button
                variant="link"
                loading={summaryRetrying}
                onClick={() =>
                  void retrySummary().then((ok) => {
                    if (ok) setFocusTarget({ type: "summary" });
                  })
                }
              >
                {it.retry}
              </Button>
            }
          >
            {text.summaryError}
          </Alert>
        ) : summaryRows.length > 0 ? (
          <Summary
            rows={summaryRows}
            now={loaded.now}
            titleRef={summaryTitleRef}
          />
        ) : null}
        {turnRows.length > 0 || notice ? (
          <section
            className="notifiche__sezione"
            aria-labelledby={turnRows.length > 0 ? TURN_HEADING : undefined}
            data-sezione="tocca"
          >
            {turnRows.length > 0 ? (
              <>
                <div className="titolo-gruppo">
                  <h2
                    className="titolo-gruppo__titolo"
                    id={TURN_HEADING}
                    aria-label={plural(text.yourTurnCount, turnRows.length)}
                  >
                    {text.yourTurnTitle}
                    <span className="titolo-gruppo__conto">
                      {turnRows.length}
                    </span>
                  </h2>
                </div>
                <ul className="righe-notifiche">
                  {turnRows.map((row) => (
                    <TurnRowItem
                      key={row.notificationId}
                      row={row}
                      busy={busy.has(row.notificationId)}
                      inactive={!online}
                      leaving={leaving.has(row.notificationId)}
                      snoozeHidden={snoozed.has(row.notificationId)}
                      onDone={() => void markDone(row)}
                      onSnooze={() => void snooze(row)}
                    />
                  ))}
                </ul>
              </>
            ) : null}
            {notice ? (
              <Alert
                variant="errore"
                icon={notice.icon}
                tabIndex={-1}
                alertRef={noticeRef}
              >
                {notice.text}
              </Alert>
            ) : null}
          </section>
        ) : null}
        {homeRows.length > 0 ? (
          <section
            className="notifiche__sezione"
            aria-labelledby={HOME_HEADING}
            data-sezione="casa"
          >
            <div className="titolo-gruppo">
              <h2
                className="titolo-gruppo__titolo"
                id={HOME_HEADING}
                tabIndex={-1}
                aria-label={
                  unreadHome > 0
                    ? t(text.homeUnreadName, { unread })
                    : text.homeTitle
                }
              >
                {text.homeTitle}
                {unreadHome > 0 ? (
                  <span className="titolo-gruppo__conto">{unread}</span>
                ) : null}
              </h2>
            </div>
            <ul className="righe-notifiche">
              {homeRows.map((row) => (
                <HomeRowItem
                  key={row.notificationId}
                  row={row}
                  unread={newIds.has(row.notificationId)}
                />
              ))}
            </ul>
          </section>
        ) : null}
        {empty ? (
          <div className="notifiche-vuoto">
            <Icon name="bell" size="xl" className="notifiche-vuoto__icona" />
            <h2 className="notifiche-vuoto__titolo" tabIndex={-1}>
              {text.emptyTitle}
            </h2>
            <p className="notifiche-vuoto__frase">{text.emptyText}</p>
          </div>
        ) : null}
        {computer && !empty ? (
          <>
            {markFailure ? (
              <Alert variant="errore" icon={failureIcon(markFailure)}>
                {markFailure === "network"
                  ? text.markAllNetwork
                  : text.markAllServer}
              </Alert>
            ) : null}
            <div className="notifiche__piede">
              <Button variant="link" href="/impostazioni/notifiche">
                {it.shell.settingsTitle}
              </Button>
              <Button
                variant="secondary"
                small
                loading={marking}
                disabled={!allMarked && newIds.size === 0}
                inactive={allMarked || !online}
                onClick={() => void markAll()}
              >
                {text.markAll}
              </Button>
            </div>
          </>
        ) : null}
        <div role="status" className="visivamente-nascosto">
          {announcement}
        </div>
      </div>
    </main>
  );
}
