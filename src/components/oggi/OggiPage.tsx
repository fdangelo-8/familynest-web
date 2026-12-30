"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import {
  EventDetailPanel,
  type EventPanelEntry,
} from "@/components/impegni/EventDetailPanel";
import {
  panelTargetOfHref,
  useEventPanelAddress,
} from "@/components/impegni/useEventPanelAddress";
import { withInitials } from "@/components/settimana/model";
import { useNest } from "@/components/ui/AppFrame/NestProvider";
import {
  usePageShortcuts,
  type PageShortcut,
} from "@/components/ui/AppFrame/Shortcuts";
import { Button } from "@/components/ui/Button/Button";
import { InstallInvite } from "@/components/install/InstallInvite";
import { useLens } from "@/components/ui/Lens/Lens";
import { TodaySkeleton } from "@/components/ui/Skeleton/TodaySkeleton";
import { SlowNotice } from "@/components/ui/SlowNotice/SlowNotice";
import { TodayScene } from "@/components/ui/TodayScene/TodayScene";
import { useShellLayout, useTabletPortrait } from "@/lib/breakpoints";
import { useOnline, useSlowAfter } from "@/lib/connection";
import {
  addDaysToDayKey,
  dayMoment,
  formatGreeting,
  formatLongDay,
  formatTime,
  toDayKey,
} from "@/lib/datetime";
import { canKeepLocalCopy } from "@/lib/device-data";
import { t } from "@/lib/i18n";
import { useEntryWithPending } from "@/lib/pending-events";
import { createClient } from "@/lib/supabase/client";
import { isSnapshotCurrent } from "@/lib/today-snapshot";
import { useInstalledApp } from "@/lib/use-installed-app";
import { modelFromSnapshot, viewOfCopyTile } from "./from-snapshot";
import { it } from "./messages/it";
import { HomeTile } from "./HomeTiles";
import {
  buildDay,
  buildStarter,
  buildSummary,
  buildUpcoming,
  eventRowsOf,
  UPCOMING_DAYS,
  type DayModel,
  type UpcomingDay,
} from "./model";
import { OfflineNotice, OggiMain, OggiView, SceneWindow } from "./OggiView";
import {
  buildTiles,
  enabledTiles,
  isEmptyTile,
  viewOfTile,
  type TileView,
} from "./tiles";
import { useChecks } from "./useChecks";
import {
  LoadFailed,
  CountsPlaceholder,
  OggiSkeletonColumns,
  StarterList,
  Summary,
  Top,
  UpdateFailed,
  type PanelOfRow,
} from "./Sections";
import { useOggi, type CopyOwner } from "./useOggi";

const SHORTCUTS: PageShortcut[] = [
  { key: "↑", label: it.shortcutPrevious },
  { key: "↓", label: it.shortcutNext },
];
const NO_SHORTCUTS: PageShortcut[] = [];

/** The events the panel passes through with ↑ ↓, in the order of the page. */
function panelEntries(
  today: DayModel | null,
  upcoming: readonly UpcomingDay[],
): EventPanelEntry[] {
  const rows = [
    ...(today ? eventRowsOf(today) : []),
    ...upcoming.flatMap((day) => day.rows),
  ];
  const entries = new Map<string, EventPanelEntry>();
  for (const row of rows) {
    const target = row.href === null ? null : panelTargetOfHref(row.href);
    // An event of more days is in two places and counts once.
    if (target && row.href !== null && !entries.has(row.href)) {
      entries.set(row.href, { ...target, title: row.title });
    }
  }
  return [...entries.values()];
}

/** What the server sends: the clock and the data are the browser's. */
function Waiting() {
  return (
    <>
      {/*The place of the date and the greeting: the clock is the browser's */}
      <div className="oggi-pagina__cima-segnaposto" aria-hidden="true" />
      <TodaySkeleton />
    </>
  );
}

function OggiContent({ nowMs, owner }: { nowMs: number; owner: CopyOwner }) {
  const { me } = useNest();
  const [lens] = useLens();
  const desktop = useShellLayout() !== "telefono";
  const todayKey = toDayKey(nowMs);
  const tomorrowKey = addDaysToDayKey(todayKey, 1);
  const oggi = useOggi(todayKey, owner);
  const { data } = oggi;
  const online = useOnline();
  // The copy of the phone, while there is no reading (#1008).
  const copy =
    !data &&
    oggi.copy &&
    oggi.copy.dayKey === todayKey &&
    isSnapshotCurrent(oggi.copy, new Date(nowMs))
      ? oggi.copy
      : null;
  const fromCopy = useMemo(
    () => (copy ? modelFromSnapshot(copy, lens, nowMs) : null),
    [copy, lens, nowMs],
  );
  // The reading failed with the copy on screen; during the round after the
  // network is back nothing is said.
  const stale = data
    ? oggi.stale
    : Boolean(copy && oggi.settled && oggi.failure && !oggi.reading);
  // The panel of an event and its address (#1024).
  const address = useEventPanelAddress("/oggi");
  const opener = useRef<HTMLElement | null>(null);
  usePageShortcuts(desktop ? SHORTCUTS : NO_SHORTCUTS);
  // Where the focus goes when the panel closes: the row of the event it shows
  // (the one clicked, when the event is in two places), else the page.
  const returnFocus = () => {
    const { target } = address;
    const page = document.getElementById("contenuto");
    if (!target?.day) return page;
    const href = address.href(target.id, target.day);
    const clicked = opener.current;
    if (clicked?.isConnected && clicked.getAttribute("href") === href) {
      return clicked;
    }
    return (
      page?.querySelector<HTMLElement>(`a[href="${CSS.escape(href)}"]`) ?? page
    );
  };
  // With «Aggiornamento non riuscito» on screen the wait is the «Riprova»
  // spinner: never two notices together. The first reading counts too: with
  // the copy on screen it can be slow.
  const slow = useSlowAfter(
    online && !stale && (oggi.reading || (!data && !oggi.settled)),
  );

  const members = useMemo(
    () => (data ? withInitials(data.people.members) : []),
    [data],
  );
  const meId = data?.people.meId ?? "";

  // The boxes of the house, with the rows checked in this page.
  const focusAfter = useRef<string | null>(null);
  const onGone = useCallback((key: string) => {
    // A row leaves while it has the focus: the focus goes to the next row, or
    // to the «+» of its box, or to the page when the box leaves too.
    const row = document.querySelector<HTMLElement>(
      `[data-row="${CSS.escape(key)}"]`,
    );
    if (!row?.contains(document.activeElement)) return;
    const near = (row.nextElementSibling ??
      row.previousElementSibling) as HTMLElement | null;
    const section = row.closest<HTMLElement>("[data-tile]");
    focusAfter.current = near?.dataset.row
      ? `[data-row="${CSS.escape(near.dataset.row)}"] [role="checkbox"]`
      : section?.dataset.tile
        ? `[data-tile="${section.dataset.tile}"] .riquadro-casa__aggiungi`
        : "#contenuto";
  }, []);
  const checks = useChecks({ onGone });
  const { marks, settle } = checks;
  useEffect(() => {
    settle();
  }, [data, settle]);
  useLayoutEffect(() => {
    const selector = focusAfter.current;
    if (!selector) return;
    focusAfter.current = null;
    const target =
      document.querySelector<HTMLElement>(selector) ??
      document.getElementById("contenuto");
    target?.focus();
  }, [marks]);
  // With what waits on the phone for the network (#1204), on today and on all
  // the days that follow on the page («Domani», or «I prossimi giorni» on the
  // computer). On the screen only: `data`, what was read, never holds it.
  const shown = useEntryWithPending(
    data ?? undefined,
    todayKey,
    1 + UPCOMING_DAYS,
    data?.people.members,
  );
  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);
  const tiles = useMemo(
    () =>
      data
        ? buildTiles({
            data,
            lens,
            meId,
            members,
            now: nowDate,
          })
        : null,
    [data, lens, meId, members, nowDate],
  );
  const views = useMemo(
    () =>
      tiles
        ? {
            my_things: viewOfTile(tiles.my_things, marks),
            shopping: viewOfTile(tiles.shopping, marks),
            deadlines: viewOfTile(tiles.deadlines, marks),
          }
        : null,
    [tiles, marks],
  );

  // The person who joined with an invitation: a sentence under the counts.
  const welcome = data?.welcome;
  const invited = welcome?.status === "named" || welcome?.status === "unnamed";
  const inviter = welcome?.status === "named" ? welcome.inviterName : null;

  const liveToday = useMemo(
    () =>
      shown
        ? buildDay({
            events: shown.events,
            lens,
            meId,
            members,
            dayKey: todayKey,
            nowMs,
            live: true,
          })
        : null,
    [shown, lens, meId, members, todayKey, nowMs],
  );
  const liveTomorrow = useMemo(
    () =>
      shown
        ? buildDay({
            events: shown.events,
            lens,
            meId,
            members,
            dayKey: tomorrowKey,
            nowMs,
            live: false,
            hideBusy: true,
          })
        : null,
    [shown, lens, meId, members, tomorrowKey, nowMs],
  );
  const liveUpcoming = useMemo(
    () =>
      shown && desktop
        ? buildUpcoming({
            events: shown.events,
            lens,
            meId,
            members,
            todayKey,
            nowMs,
          })
        : [],
    [shown, desktop, lens, meId, members, todayKey, nowMs],
  );
  const today = liveToday ?? fromCopy?.today ?? null;
  const tomorrow = liveTomorrow ?? fromCopy?.tomorrow ?? null;
  const upcoming = fromCopy && desktop ? fromCopy.upcoming : liveUpcoming;
  const summary = useMemo(
    () =>
      shown && invited
        ? buildSummary({
            events: shown.events,
            members: shown.people.members,
            shoppingCount: shown.shoppingCount,
            nowMs,
          })
        : null,
    [shown, invited, nowMs],
  );

  // Starter list: when every step is done the database is asked to close it.
  // From `data`, not `shown`: an event still on the phone can be taken back or
  // refused, and must not close the list on the server.
  const starter = useMemo(
    () =>
      data
        ? buildStarter({
            household: data.household,
            invites: data.invites,
            isCreator: data.people.isCreator,
            members: data.people.members,
            events: data.events,
            nowMs,
          })
        : null,
    [data, nowMs],
  );
  const completing = useRef(false);
  const toComplete =
    starter?.allDone === true && data?.household.starterCompletedAt === null;
  useEffect(() => {
    if (!toComplete || completing.current) return;
    completing.current = true;
    void (async () => {
      // A failure is silent: the list stays, and it is tried again next time.
      try {
        await createClient().rpc("complete_starter_list");
      } catch {
        // Nothing to say.
      }
    })();
  }, [toComplete]);

  const greeting = invited ? it.greetingInvited : formatGreeting(nowMs);
  const name = me?.name ?? null;

  // With the computer shape an event opens in the panel on the right (#1024).
  // It is drawn beside the page (a portal of the frame); the key keeps it the
  // same while the page goes from the skeleton to the content.
  const panel = (entries: EventPanelEntry[]) =>
    desktop && address.target ? (
      <EventDetailPanel
        key="pannello"
        target={address.target}
        entries={entries}
        onStep={address.open}
        onClose={address.close}
        returnFocus={returnFocus}
      />
    ) : null;

  // Nothing read yet and no copy: the date and the greeting are there, the
  // rest is a sketch.
  if (!today || !tomorrow || (!views && !fromCopy)) {
    const failed = oggi.settled && oggi.failure ? oggi.failure : null;
    const top = (
      <Top date={formatLongDay(nowMs)} greeting={greeting} name={name} />
    );
    return (
      <>
        {desktop ? (
          <div className="fascia-oggi">
            <div>
              {top}
              {failed ? null : <CountsPlaceholder />}
            </div>
            <SceneWindow nowMs={nowMs} />
          </div>
        ) : (
          top
        )}
        {failed ? (
          <LoadFailed
            reason={failed}
            retrying={oggi.retrying}
            onRetry={oggi.retry}
          />
        ) : desktop ? (
          <OggiSkeletonColumns />
        ) : (
          <TodaySkeleton />
        )}
        {panel([])}
      </>
    );
  }

  // The boxes, from the reading or from the copy.
  const boxes = data
    ? enabledTiles(data.layout).map((entry) => ({
        size: entry.size,
        view: views![entry.tile as keyof NonNullable<typeof views>],
      }))
    : fromCopy!.tiles.map((entry) => ({
        size: entry.size,
        view: viewOfCopyTile(entry, marks),
      }));
  const tileNodes = boxes.flatMap(({ size, view }) =>
    isEmptyTile(view, size)
      ? []
      : [
          <HomeTile
            key={view.tile.key}
            view={view}
            size={size}
            onCheck={checks.toggle}
          />,
        ],
  );
  // The counts of the top follow the checks at once, like the boxes.
  const countOf = (key: TileView["tile"]["key"], otherwise: number) =>
    boxes.find((box) => box.view.tile.key === key)?.view.count ?? otherwise;
  const counts = views
    ? {
        events: today.remaining,
        todos: views.my_things.count,
        shopping: views.shopping.count,
      }
    : {
        events: fromCopy!.counts.events,
        todos: countOf("my_things", fromCopy!.counts.todos),
        shopping: countOf("shopping", fromCopy!.counts.shopping),
      };

  // When the rows on screen were read.
  const readAt = copy ? Date.parse(copy.savedAt) : oggi.lastOkAt || nowMs;
  // Without a connection that notice takes the place of the failed update.
  // With no queue on this device nothing promises to leave on its own.
  const offlineNotice = online ? null : (
    <OfflineNotice
      desktop={desktop}
      at={readAt}
      text={canKeepLocalCopy() ? it.offlineText : it.offlineTextNoQueue}
    >
      <Button variant="link" loading={oggi.retrying} onClick={oggi.retry}>
        {it.retry}
      </Button>
    </OfflineNotice>
  );
  const updateFailed =
    online && stale ? (
      <div className="oggi-pagina__avviso">
        <UpdateFailed
          at={readAt}
          retrying={oggi.retrying}
          onRetry={oggi.retry}
        />
      </div>
    ) : null;
  // When the failed update shows, the slow notice leaves at once, with no
  // fade: the two are never on screen together.
  const slowNotice = updateFailed ? null : (
    <SlowNotice visible={slow} data-testid="rete-lenta">
      {t(it.slowText, { time: formatTime(readAt) })}
    </SlowNotice>
  );
  const summaryBlock =
    summary && data ? (
      <Summary
        view={summary}
        inviter={inviter}
        askForCalendar={!data.household.hasLinkedCalendar}
      />
    ) : null;
  // A completed list stays for 24 hours (A21 #554): `buildStarter` decides.
  const starterBlock =
    starter && !summary ? (
      <StarterList view={starter} desktop={desktop} />
    ) : null;
  const panelOf: PanelOfRow | undefined = desktop
    ? (row) => {
        const target = row.href === null ? null : panelTargetOfHref(row.href);
        if (!target) return undefined;
        return {
          href: address.href(target.id, target.day),
          current:
            address.target?.id === target.id &&
            address.target.day === target.day,
          onOpen: (element) => {
            opener.current = element;
            address.open(target.id, target.day);
          },
        };
      }
    : undefined;

  return (
    <>
      <OggiView
        desktop={desktop}
        nowMs={nowMs}
        greeting={greeting}
        name={name}
        today={today}
        tomorrow={tomorrow}
        tomorrowKey={tomorrowKey}
        tomorrowPartial={fromCopy?.tomorrowPartial}
        upcoming={upcoming}
        counts={counts}
        tiles={tileNodes}
        offlineNotice={offlineNotice}
        updateFailed={updateFailed}
        slowNotice={slowNotice}
        summaryBlock={summaryBlock}
        starterBlock={starterBlock}
        panelOf={panelOf}
      />
      {/* The invite to add the icon (#148): only on the phone shape */}
      {desktop ? (
        panel(panelEntries(today, starterBlock ? [] : upcoming))
      ) : (
        <InstallInvite />
      )}
    </>
  );
}

/** Oggi (`/oggi`): the home of the Nest. */
export function OggiPage({ owner }: { owner: CopyOwner }) {
  const nowMs = useNowMinute();
  const desktop = useShellLayout() !== "telefono";
  const installed = useInstalledApp();
  const tablet = useTabletPortrait();
  // The scene at the top of the installed app on the phone. It follows the
  // moment of the greeting, so it waits for the clock.
  const scene =
    nowMs !== 0 && !desktop && installed ? (
      <TodayScene
        shape={tablet ? "largo" : "telefono"}
        moment={dayMoment(nowMs)}
      />
    ) : null;
  return (
    <OggiMain scene={scene}>
      {nowMs === 0 ? <Waiting /> : <OggiContent nowMs={nowMs} owner={owner} />}
    </OggiMain>
  );
}
