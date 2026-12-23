"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import { withInitials } from "@/components/settimana/model";
import { useNest } from "@/components/ui/AppFrame/NestProvider";
import { Button } from "@/components/ui/Button/Button";
import { useLens } from "@/components/ui/Lens/Lens";
import { useShellLayout } from "@/lib/breakpoints";
import {
  addDaysToDayKey,
  dayMoment,
  formatGreeting,
  formatLongDay,
  toDayKey,
} from "@/lib/datetime";
import { createClient } from "@/lib/supabase/client";
import { it } from "./messages/it";
import { HomeTile } from "./HomeTiles";
import {
  buildDay,
  buildStarter,
  buildSummary,
  buildUpcoming,
  tomorrowPlace,
} from "./model";
import { buildTiles, enabledTiles, viewOfTile, type TileView } from "./tiles";
import { useChecks } from "./useChecks";
import {
  Counts,
  DayBlock,
  LoadFailed,
  CountsPlaceholder,
  OggiSkeleton,
  OggiSkeletonColumns,
  StarterList,
  Summary,
  TomorrowBlock,
  Top,
  UpcomingBlock,
  UpdateFailed,
} from "./Sections";
import { useOggi } from "./useOggi";

/** What the server sends: the clock and the data are the browser's. */
function Waiting() {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div className="oggi-pagina">
        {/*The place of the date and the greeting: the clock is the browser's */}
        <div className="oggi-pagina__cima-segnaposto" aria-hidden="true" />
        <OggiSkeleton />
      </div>
    </main>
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
      data
        ? buildDay({
            events: data.events,
            lens,
            meId,
            members,
            dayKey: todayKey,
            nowMs,
            live: true,
          })
        : null,
    [data, lens, meId, members, todayKey, nowMs],
  );
  const tomorrow = useMemo(
    () =>
      data
        ? buildDay({
            events: data.events,
            lens,
            meId,
            members,
            dayKey: tomorrowKey,
            nowMs,
            live: false,
            hideBusy: true,
          })
        : null,
    [data, lens, meId, members, tomorrowKey, nowMs],
  );
  const upcoming = useMemo(
    () =>
      data && desktop
        ? buildUpcoming({
            events: data.events,
            lens,
            meId,
            members,
            todayKey,
            nowMs,
          })
        : [],
    [data, desktop, lens, meId, members, todayKey, nowMs],
  );
  const summary = useMemo(
    () =>
      data && invited
        ? buildSummary({
            events: data.events,
            members: data.people.members,
            shoppingCount: data.shoppingCount,
            nowMs,
          })
        : null,
    [data, invited, nowMs],
  );

  // Starter list: when every step is done the database is asked to close it.
  const starter = useMemo(
    () =>
      data
        ? buildStarter({
            household: data.household,
            invites: data.invites,
            isAdmin: data.people.isAdmin,
            members: data.people.members,
            events: data.events,
            nowMs,
          })
        : null,
    [data, nowMs],
  );
  const [completion, setCompletion] = useState<"idle" | "done" | "failed">(
    "idle",
  );
  const completing = useRef(false);
  const starterAllDone = starter?.allDone === true;
  useEffect(() => {
    if (!starterAllDone || completing.current) return;
    completing.current = true;
    void (async () => {
      let closed = false;
      try {
        const { data: result, error } = await createClient().rpc(
          "complete_starter_list",
        );
        closed = !error && result === true;
      } catch {
        closed = false;
      }
      // A failure is silent: the list stays, and it is tried again next time.
      setCompletion(closed ? "done" : "failed");
    })();
  }, [starterAllDone]);
  const showStarter =
    starter !== null && !(starter.allDone && completion !== "failed");

  const top = (
    <Top
      date={formatLongDay(nowMs)}
      greeting={invited ? it.greetingInvited : formatGreeting(nowMs)}
      name={me?.name ?? null}
    />
  );

  // Nothing read yet: the date and the greeting are there, the rest is a sketch.
  if (!data || !today || !tomorrow || !views) {
    const failed = oggi.settled && oggi.failure ? oggi.failure : null;
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        <div className="oggi-pagina">
          {desktop ? (
            <div className="fascia-oggi">
              <div>
                {top}
                {failed ? null : <CountsPlaceholder />}
              </div>
              <div className="fascia-oggi__scena" aria-hidden="true" />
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
            <OggiSkeleton />
          )}
        </div>
      </main>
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
  const updateFailed = oggi.stale ? (
    <div className="oggi-pagina__avviso">
      <UpdateFailed
        at={oggi.lastOkAt || nowMs}
        retrying={oggi.retrying}
        onRetry={oggi.retry}
      />
    </div>
  ) : null;
  const summaryBlock = summary ? (
    <Summary
      view={summary}
      inviter={inviter}
      askForCalendar={!data.household.hasLinkedCalendar}
    />
  ) : null;
  const starterBlock =
    showStarter && starter && !summary ? <StarterList view={starter} /> : null;
  const dayBlock = (
    <DayBlock
      model={today}
      tomorrowKey={tomorrowKey}
      firstDay={starterBlock !== null}
    />
  );

  if (desktop) {
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        <div className="oggi-pagina">
          <div className="fascia-oggi">
            <div>
              {top}
              {counts}
            </div>
            <div className="fascia-oggi__scena" aria-hidden="true" />
          </div>
          {updateFailed}
          <div className="colonne colonne--oggi oggi-pagina__colonne">
            <div className="oggi-pagina__colonna-giornata">
              {summaryBlock}
              {dayBlock}
            </div>
            {/* The boxes of the house; the place stays when there are none */}
            {tilesBlock ?? <div />}
            {starterBlock ?? <UpcomingBlock days={upcoming} />}
          </div>
          {customizeLink}
        </div>
      </main>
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
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div className="oggi-pagina">
        {top}
        {counts}
        {updateFailed}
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
    </main>
  );
}

/** Oggi (`/oggi`): the home of the Nest. */
export function OggiPage() {
  const nowMs = useNowMinute();
  if (nowMs === 0) return <Waiting />;
  return <OggiContent nowMs={nowMs} />;
}
