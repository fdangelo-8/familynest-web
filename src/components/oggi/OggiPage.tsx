"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import { withInitials } from "@/components/settimana/model";
import { useNest } from "@/components/ui/AppFrame/NestProvider";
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
import styles from "./oggi.module.css";
import {
  buildDay,
  buildStarter,
  buildSummary,
  buildUpcoming,
  countTodos,
  tomorrowPlace,
} from "./model";
import {
  Counts,
  DayBlock,
  LoadFailed,
  OggiSkeleton,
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
      <div>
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
  if (!data || !today || !tomorrow) {
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        <div>
          {desktop ? (
            <div className="fascia-oggi">
              <div>{top}</div>
              <div className="fascia-oggi__scena" aria-hidden="true" />
            </div>
          ) : (
            top
          )}
          {oggi.settled && oggi.failure ? (
            <LoadFailed
              reason={oggi.failure}
              retrying={oggi.retrying}
              onRetry={oggi.retry}
            />
          ) : (
            <OggiSkeleton />
          )}
        </div>
      </main>
    );
  }

  const counts = (
    <Counts
      events={today.remaining}
      todos={countTodos(data.todos, lens, meId)}
      shopping={data.shoppingCount}
      todayKey={todayKey}
    />
  );
  const updateFailed = oggi.stale ? (
    <div className={styles.avviso}>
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
        <div>
          <div className="fascia-oggi">
            <div>
              {top}
              {counts}
            </div>
            <div className="fascia-oggi__scena" aria-hidden="true" />
          </div>
          {updateFailed}
          <div className="colonne colonne--oggi">
            <div className={styles.colonnaGiornata}>
              {summaryBlock}
              {dayBlock}
            </div>
            {/* The place of the boxes of the house (A1b) */}
            <div />
            {starterBlock ?? <UpcomingBlock days={upcoming} />}
          </div>
        </div>
      </main>
    );
  }

  // On the phone «Domani» sits after the last box of the house (none until A1b)
  // or after «La giornata»; at night, with nothing left today, in its place.
  const tomorrowShown = tomorrow.rowCount > 0;
  const instead =
    tomorrowShown &&
    tomorrowPlace(dayMoment(nowMs), today.remaining) === "instead";
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div>
        {top}
        {counts}
        {updateFailed}
        {summaryBlock ? (
          <div className={styles.sintesi}>{summaryBlock}</div>
        ) : null}
        {starterBlock}
        {instead ? null : dayBlock}
        {tomorrowShown ? (
          <TomorrowBlock model={tomorrow} tomorrowKey={tomorrowKey} />
        ) : null}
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
