import type { ReactNode } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { SceneTop } from "@/components/ui/AppFrame/SceneTop";
import { Button } from "@/components/ui/Button/Button";
import { TodayScene } from "@/components/ui/TodayScene/TodayScene";
import { dayMoment, formatLongDay, formatTime } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import { tomorrowPlace, type DayModel, type UpcomingDay } from "./model";
import {
  Counts,
  DayBlock,
  TomorrowBlock,
  Top,
  UpcomingBlock,
  type PanelOfRow,
} from "./Sections";

/**
 * What Oggi draws once it has something to show, from the reading or from the
 * copy of the phone (#1008). Presentational, with no Supabase client: the page
 * «Senza rete» draws it too.
 */

/**
 * The `main` of the page, one for all its life: what is inside changes, the
 * element stays, so the focus on it is not lost (#1174). In the installed app
 * on the phone the scene is at the top and the content rises over it
 * (`.foglio-oggi`).
 */
export function OggiMain({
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

/**
 * The scene in the window of the band on the computer. It follows the moment
 * of the greeting.
 */
export function SceneWindow({ nowMs }: { nowMs: number }) {
  return (
    <div className="fascia-oggi__scena" aria-hidden="true">
      <TodayScene shape="telefono" moment={dayMoment(nowMs)} />
    </div>
  );
}

/** «Senza rete», under the counts; `at` is when the rows were read. */
export function OfflineNotice({
  desktop,
  at,
  text,
  children,
}: {
  desktop: boolean;
  at: number;
  /** A text of the messages with `{time}` */
  text: string;
  /** Computer only: «Riprova» in the line */
  children?: ReactNode;
}) {
  const line = t(text, { time: formatTime(at) });
  return (
    <div className="oggi-pagina__avviso">
      {desktop ? (
        <Alert variant="offline" lead={it.offlineLead}>
          {line} {children}
        </Alert>
      ) : (
        <Alert variant="offline" bordered lead={it.offlineLead}>
          {line}
        </Alert>
      )}
    </div>
  );
}

export function OggiView({
  desktop,
  nowMs,
  greeting,
  name,
  today,
  tomorrow,
  tomorrowKey,
  tomorrowPartial,
  upcoming,
  counts,
  tiles,
  offlineNotice,
  updateFailed,
  slowNotice,
  summaryBlock,
  starterBlock,
  panelOf,
}: {
  desktop: boolean;
  nowMs: number;
  greeting: string;
  name: string | null;
  today: DayModel;
  tomorrow: DayModel;
  tomorrowKey: string;
  tomorrowPartial?: boolean;
  upcoming: UpcomingDay[];
  counts: { events: number; todos: number; shopping: number };
  /** The boxes of the house, in order; empty ones left out */
  tiles: ReactNode[];
  offlineNotice: ReactNode;
  updateFailed?: ReactNode;
  slowNotice?: ReactNode;
  summaryBlock?: ReactNode;
  starterBlock?: ReactNode;
  panelOf?: PanelOfRow;
}) {
  const top = (
    <Top date={formatLongDay(nowMs)} greeting={greeting} name={name} />
  );
  const countsBlock = (
    <Counts
      events={counts.events}
      todos={counts.todos}
      shopping={counts.shopping}
      todayKey={today.dayKey}
    />
  );
  // The tiles stand in a plain box: they touch each other with their own gap.
  const tilesBlock =
    tiles.length > 0 ? <div className="riquadri-casa">{tiles}</div> : null;
  const customizeLink = (
    <div>
      <Button variant="link-secondario" href="/oggi/personalizza">
        {it.customize}
      </Button>
    </div>
  );
  const dayBlock = (
    <DayBlock
      model={today}
      tomorrowKey={tomorrowKey}
      firstDay={Boolean(starterBlock)}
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
            <div className="entra-dissolvenza">{countsBlock}</div>
          </div>
          <SceneWindow nowMs={nowMs} />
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
      </>
    );
  }

  // On the phone «Domani» sits after the last box of the house in the morning
  // and in the afternoon, right after «La giornata» from 19:00, and in its
  // place at night with nothing left today. «Domani» is always there: with
  // nothing tomorrow it says «Domani è libero».
  const place = tomorrowPlace(dayMoment(nowMs), today.remaining);
  const tomorrowBlock = (
    <TomorrowBlock
      model={tomorrow}
      tomorrowKey={tomorrowKey}
      partial={tomorrowPartial}
    />
  );
  return (
    <>
      {top}
      <div className="entra-dissolvenza">
        {countsBlock}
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
    </>
  );
}
