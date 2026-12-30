"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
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
import { Alert } from "@/components/ui/Alert/Alert";
import { useNest } from "@/components/ui/AppFrame/NestProvider";
import { SceneTop } from "@/components/ui/AppFrame/SceneTop";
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
import { useInstalledApp } from "@/lib/use-installed-app";
import { it } from "./messages/it";
import { HomeTile } from "./HomeTiles";
import {
  buildDay,
  buildStarter,
  buildSummary,
  buildUpcoming,
  eventRowsOf,
  tomorrowPlace,
  UPCOMING_DAYS,
  type DayModel,
  type UpcomingDay,
} from "./model";
import { buildTiles, enabledTiles, viewOfTile, type TileView } from "./tiles";
import { useChecks } from "./useChecks";
import {
  Counts,
  DayBlock,
  LoadFailed,
  CountsPlaceholder,
  OggiSkeletonColumns,
  StarterList,
  Summary,
  TomorrowBlock,
  Top,
  UpcomingBlock,
  UpdateFailed,
  type PanelOfRow,
} from "./Sections";
import { useOggi } from "./useOggi";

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

/**
 * The `main` of the page, one for all its life: what is inside changes, the
 * element stays, so the focus on it is not lost (#1174). In the installed app
 * on the phone the scene is at the top and the content rises over it
 * (`.foglio-oggi`).
 */
function OggiMain({
  scene,
  children,
}: {
  scene: ReactNode;
  children: ReactNode;
}) {
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className={
        scene ? "pagina pagina-desktop pagina--scena" : "pagina pagina-desktop"
      }
    >
      {scene ? <SceneTop>{scene}</SceneTop> : null}
      {/* Always there: the content is not remounted when the scene comes */}
      <div className={scene ? "foglio-oggi" : undefined}>
        <div className="oggi-pagina">{children}</div>
      </div>
    </main>
  );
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

function OggiContent({ nowMs }: { nowMs: number }) {
  const { me } = useNest();
  const [lens] = useLens();
  const desktop = useShellLayout() !== "telefono";
  const todayKey = toDayKey(nowMs);
  const tomorrowKey = addDaysToDayKey(todayKey, 1);
  const oggi = useOggi(todayKey);
  const { data } = oggi;
  const online = useOnline();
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
  // spinner: never two notices together.
  const slow = useSlowAfter(oggi.reading && online && !oggi.stale);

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

  const today = useMemo(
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
  const tomorrow = useMemo(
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
  const upcoming = useMemo(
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
  // A completed list stays for 24 hours (A21 #554): `buildStarter` decides.
  const showStarter = starter !== null;

  const top = (
    <Top
      date={formatLongDay(nowMs)}
      greeting={invited ? it.greetingInvited : formatGreeting(nowMs)}
      name={me?.name ?? null}
    />
  );

  // The scene in the window of the band on the computer. It follows the moment
  // of the greeting.
  const sceneWindow = (
    <div className="fascia-oggi__scena" aria-hidden="true">
      <TodayScene shape="telefono" moment={dayMoment(nowMs)} />
    </div>
  );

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

  // Nothing read yet: the date and the greeting are there, the rest is a sketch.
  if (!data || !today || !tomorrow || !views) {
    const failed = oggi.settled && oggi.failure ? oggi.failure : null;
    return (
      <>
        {desktop ? (
          <div className="fascia-oggi">
            <div>
              {top}
              {failed ? null : <CountsPlaceholder />}
            </div>
            {sceneWindow}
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

  // The counts of the top follow the checks at once, like the boxes.
  const counts = (
    <Counts
      events={today.remaining}
      todos={views.my_things.count}
      shopping={views.shopping.count}
      todayKey={todayKey}
    />
  );
  const tileNodes = enabledTiles(data.layout).flatMap((entry) => {
    const view: TileView = views[entry.tile as keyof typeof views];
    const empty =
      entry.size === "count_only"
        ? view.count === 0
        : view.count === 0 && view.shown.length === 0;
    return empty
      ? []
      : [
          <HomeTile
            key={entry.tile}
            view={view}
            size={entry.size}
            onCheck={checks.toggle}
          />,
        ];
  });
  // The tiles stand in a plain box: they touch each other with their own gap.
  const tilesBlock =
    tileNodes.length > 0 ? (
      <div className="riquadri-casa">{tileNodes}</div>
    ) : null;
  const customizeLink = (
    <div>
      <Button variant="link-secondario" href="/oggi/personalizza">
        {it.customize}
      </Button>
    </div>
  );
  // Without a connection that notice takes the place of the failed update.
  // With no queue on this device nothing promises to leave on its own.
  const offlineText = t(
    canKeepLocalCopy() ? it.offlineText : it.offlineTextNoQueue,
    { time: formatTime(oggi.lastOkAt || nowMs) },
  );
  const offlineNotice = online ? null : (
    <div className="oggi-pagina__avviso">
      {desktop ? (
        <Alert variant="offline" lead={it.offlineLead}>
          {offlineText}{" "}
          <Button variant="link" loading={oggi.retrying} onClick={oggi.retry}>
            {it.retry}
          </Button>
        </Alert>
      ) : (
        <Alert variant="offline" bordered lead={it.offlineLead}>
          {offlineText}
        </Alert>
      )}
    </div>
  );
  const updateFailed =
    online && oggi.stale ? (
      <div className="oggi-pagina__avviso">
        <UpdateFailed
          at={oggi.lastOkAt || nowMs}
          retrying={oggi.retrying}
          onRetry={oggi.retry}
        />
      </div>
    ) : null;
  // When the failed update shows, the slow notice leaves at once, with no
  // fade: the two are never on screen together.
  const slowNotice = updateFailed ? null : (
    <SlowNotice visible={slow} data-testid="rete-lenta">
      {t(it.slowText, { time: formatTime(oggi.lastOkAt || nowMs) })}
    </SlowNotice>
  );
  const summaryBlock = summary ? (
    <Summary
      view={summary}
      inviter={inviter}
      askForCalendar={!data.household.hasLinkedCalendar}
    />
  ) : null;
  const starterBlock =
    showStarter && starter && !summary ? (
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
  const dayBlock = (
    <DayBlock
      model={today}
      tomorrowKey={tomorrowKey}
      firstDay={starterBlock !== null}
      panelOf={panelOf}
    />
  );

  if (desktop) {
    // The content comes in over the skeleton with a fade, nothing moves.
    return (
      <>
        <div className="fascia-oggi">
          <div>
            {top}
            <div className="entra-dissolvenza">{counts}</div>
          </div>
          {sceneWindow}
        </div>
        <div className="entra-dissolvenza">
          {slowNotice}
          <div className="colonne colonne--oggi oggi-pagina__colonne">
            <div className="oggi-pagina__colonna-giornata">
              {offlineNotice ?? updateFailed}
              {summaryBlock}
              {dayBlock}
            </div>
            {/* The boxes of the house; the place stays when there are none */}
            {tilesBlock ?? <div />}
            {starterBlock ?? (
              <UpcomingBlock days={upcoming} panelOf={panelOf} />
            )}
          </div>
          {customizeLink}
        </div>
        {panel(panelEntries(today, starterBlock ? [] : upcoming))}
      </>
    );
  }

  // On the phone «Domani» sits after the last box of the house in the morning
  // and in the afternoon, right after «La giornata» from 19:00, and in its
  // place at night with nothing left today. «Domani» is always there: with
  // nothing tomorrow it says «Domani è libero».
  const place = tomorrowPlace(dayMoment(nowMs), today.remaining);
  const tomorrowBlock = (
    <TomorrowBlock model={tomorrow} tomorrowKey={tomorrowKey} />
  );
  return (
    <>
      {top}
      <div className="entra-dissolvenza">
        {counts}
        {offlineNotice ?? updateFailed}
        {slowNotice}
        {summaryBlock ? (
          <div className="oggi-pagina__sintesi">{summaryBlock}</div>
        ) : null}
        {starterBlock}
        {place === "instead" ? null : dayBlock}
        {place === "after-tiles" ? null : tomorrowBlock}
        {tilesBlock}
        {place === "after-tiles" ? tomorrowBlock : null}
        {customizeLink}
      </div>
      {/* The invite to add the icon (#148): only on the phone shape */}
      <InstallInvite />
    </>
  );
}

/** Oggi (`/oggi`): the home of the Nest. */
export function OggiPage() {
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
      {nowMs === 0 ? <Waiting /> : <OggiContent nowMs={nowMs} />}
    </OggiMain>
  );
}
