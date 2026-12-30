import Link from "next/link";
import { useId, type ReactNode } from "react";
import {
  EventRowView,
  type EventRowPanel,
} from "@/components/settimana/WeekRows";
import type { EventRow } from "@/components/settimana/model";
import { Alert } from "@/components/ui/Alert/Alert";
import { AvatarStack } from "@/components/ui/AvatarStack/AvatarStack";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { PageError } from "@/components/ui/PageError/PageError";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { Tag } from "@/components/ui/Tag/Tag";
import { capitalize, plural, rich, t } from "@/lib/i18n";
import { formatTime } from "@/lib/datetime";
import { it } from "./messages/it";
import type {
  DayItem,
  DayModel,
  NowRow,
  StarterView,
  SummaryView,
  TogetherRow,
  UpcomingDay,
} from "./model";
import { dayMeta, eventRowsOf, TOMORROW_MAX_ROWS } from "./model";
import type { ReadFailure } from "./read";

/**
 * The parts of Oggi (#534, A1a). Presentational: the page passes the models and
 * the callbacks. Classes of the block «A1 · OGGI» of `components.css`.
 */

/* ---------- Top ---------- */

export function Top({
  date,
  greeting,
  name,
}: {
  date: string;
  greeting: string;
  name: string | null;
}) {
  return (
    <div className="cima-oggi">
      <p className="cima-oggi__data">{date}</p>
      <h1 className="cima-oggi__saluto" tabIndex={-1}>
        {name ? (
          <>
            {greeting}, <b>{name}</b>
          </>
        ) : (
          greeting
        )}
      </h1>
    </div>
  );
}

/* ---------- Counts ---------- */

type CountsProps = {
  events: number;
  todos: number;
  shopping: number;
  todayKey: string;
};

function Count({
  count,
  forms,
  href,
  prefetch,
}: {
  count: number;
  forms: { zero: string; one: string; other: string };
  href: string;
  prefetch?: boolean;
}) {
  const zero = count === 0;
  return (
    <li>
      <Link
        href={href}
        prefetch={prefetch}
        className={zero ? "conti__conto conti__conto--zero" : "conti__conto"}
      >
        {zero ? null : <span className="conti__numero">{count}</span>}
        <span className="conti__etichetta">
          {zero ? forms.zero : count === 1 ? forms.one : forms.other}
        </span>
      </Link>
    </li>
  );
}

export function Counts({ events, todos, shopping, todayKey }: CountsProps) {
  return (
    <ul className="conti" aria-label={it.countsLabel}>
      <Count
        count={events}
        forms={it.countEvents}
        href={`/calendario/giorno?giorno=${todayKey}`}
        // Containment (#1136): this loop was seen in the run of #1135, the
        // tests of #1136 did not reproduce it.
        prefetch={false}
      />
      <Count count={todos} forms={it.countTodos} href="/casa/da-fare" />
      <Count count={shopping} forms={it.countShopping} href="/casa/spesa" />
    </ul>
  );
}

/* ---------- Rows ---------- */

function TogetherRowView({ row }: { row: TogetherRow }) {
  return (
    // Containment (#1136): under `/ricerca` and `/aggiungi` the prefetch of this
    // address of the week was repeated without end. Cause not explained.
    <Link
      href={row.href}
      prefetch={false}
      className="riga-impegno riga-impegno--insieme"
    >
      <span className="riga-impegno__ora">{row.time}</span>
      <span className="riga-impegno__testo">
        <span className="riga-impegno__titolo">{it.together}</span>
        <span className="riga-impegno__seconda">{row.second}</span>
      </span>
      <AvatarStack people={row.dots} />
    </Link>
  );
}

function NowRowView({ row }: { row: NowRow }) {
  return (
    <div
      className="adesso"
      role="separator"
      aria-label={t(it.nowLabel, { time: row.time })}
    >
      <span className="adesso__ora" aria-hidden="true">
        {row.time}
      </span>
    </div>
  );
}

/** With the computer shape the rows open the panel (#1024). */
export type PanelOfRow = (row: EventRow) => EventRowPanel | undefined;

function ItemView({ item, panelOf }: { item: DayItem; panelOf?: PanelOfRow }) {
  if (item.kind === "event") {
    return <EventRowView row={item} panel={panelOf?.(item)} />;
  }
  if (item.kind === "insieme") return <TogetherRowView row={item} />;
  return <NowRowView row={item} />;
}

/* ---------- La giornata ---------- */

function DayHead({
  titleId,
  meta,
  dayKey,
}: {
  titleId: string;
  meta: string;
  dayKey: string;
}) {
  return (
    <div className="testa-giornata">
      <div className="testa-giornata__testo">
        <h2 className="testa-giornata__titolo" id={titleId}>
          {it.dayName}
        </h2>
        {meta ? <p className="testa-giornata__meta">{meta}</p> : null}
      </div>
      <Link
        href={`/aggiungi?giorno=${dayKey}`}
        className="btn-icona btn-icona--pieno"
        aria-label={it.newEvent}
      >
        <Icon name="plus" size="l" />
      </Link>
    </div>
  );
}

export function DayBlock({
  model,
  tomorrowKey,
  firstDay,
  panelOf,
}: {
  model: DayModel;
  tomorrowKey: string;
  /** The starter list is on screen: the empty day says so (§7.3) */
  firstDay: boolean;
  panelOf?: PanelOfRow;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId}>
      <DayHead titleId={titleId} meta={dayMeta(model)} dayKey={model.dayKey} />
      {model.rowCount === 0 ? (
        firstDay ? (
          <div className="giornata-vuota">
            <h3 className="giornata-vuota__titolo">{it.firstDayTitle}</h3>
            <p className="giornata-vuota__testo">{it.firstDayText}</p>
          </div>
        ) : (
          <div className="giornata-vuota">
            <Icon name="sun" size="l" className="oggi-pagina__vuoto-icona" />
            <h3 className="giornata-vuota__titolo">{it.emptyTitle}</h3>
            <p className="giornata-vuota__testo">{it.emptyText}</p>
            <Button
              variant="secondary"
              href={`/calendario/giorno?giorno=${tomorrowKey}`}
              className="giornata-vuota__azione"
            >
              {it.emptyAction}
            </Button>
          </div>
        )
      ) : (
        <div>
          {model.items.map((item) => (
            <ItemView key={item.key} item={item} panelOf={panelOf} />
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- Domani (phone) ---------- */

export function TomorrowBlock({
  model,
  tomorrowKey,
  partial = false,
}: {
  model: DayModel;
  tomorrowKey: string;
  /** Not all the rows of tomorrow are known (copy): no number (#1008) */
  partial?: boolean;
}) {
  const titleId = useId();
  const rows = eventRowsOf(model);
  return (
    <section className="domani" aria-labelledby={titleId}>
      <div className="domani__testa">
        <h2 className="domani__titolo" id={titleId}>
          {it.tomorrow}
        </h2>
        {rows.length > 0 && !partial ? (
          <p className="domani__meta">{plural(it.dayCount, rows.length)}</p>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="domani__vuoto">{it.tomorrowFree}</p>
      ) : (
        <div>
          {rows.slice(0, TOMORROW_MAX_ROWS).map((row: EventRow) => (
            <EventRowView key={row.key} row={row} />
          ))}
        </div>
      )}
      {rows.length > TOMORROW_MAX_ROWS ? (
        <Link
          className="domani__link"
          href={`/calendario/giorno?giorno=${tomorrowKey}`}
        >
          {it.tomorrowAll}
        </Link>
      ) : null}
    </section>
  );
}

/* ---------- I prossimi giorni (computer) ---------- */

export function UpcomingBlock({
  days,
  panelOf,
}: {
  days: UpcomingDay[];
  panelOf?: PanelOfRow;
}) {
  const titleId = useId();
  return (
    <section className="prossimi-giorni" aria-labelledby={titleId}>
      <h2 className="prossimi-giorni__testa" id={titleId}>
        {it.upcomingTitle}{" "}
        <span className="t-corpo t-secondario">{it.upcomingFrom}</span>
      </h2>
      {days.length === 0 ? (
        <p className="prossimi-giorni__vuoto">{it.upcomingNothing}</p>
      ) : (
        days.map((day) => (
          <div key={day.dayKey}>
            <h3 className="prossimi-giorni__giorno">
              {day.heading}
              {day.isTomorrow ? " " : null}
              {day.isTomorrow ? <span>{it.upcomingTomorrow}</span> : null}
            </h3>
            {/* Only from the copy of the phone: a day with no rows (#1008) */}
            {day.rows.length === 0 ? (
              <p className="prossimi-giorni__vuoto">{it.tomorrowFree}</p>
            ) : null}
            {day.rows.map((row) => (
              <EventRowView key={row.key} row={row} panel={panelOf?.(row)} />
            ))}
          </div>
        ))
      )}
      <Button
        variant="quieto"
        href="/calendario"
        className="prossimi-giorni__azione"
      >
        {it.upcomingOpen}
      </Button>
    </section>
  );
}

/* ---------- Starter list, summary ---------- */

export function StarterList({
  view,
  desktop = false,
}: {
  view: StarterView;
  /** The box of the computer: the last line speaks of the box, not the list */
  desktop?: boolean;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId}>
      {/* On a computer the head and the steps sit in the box (A21 #554 §14). */}
      <div
        className={
          desktop
            ? "lista-ingresso__riquadro lista-ingresso"
            : "lista-ingresso__riquadro"
        }
      >
        <div className="testa-giornata">
          <div className="testa-giornata__testo">
            <h2 className="testa-giornata__titolo" id={titleId}>
              {view.title}
            </h2>
            <p className="testa-giornata__meta">
              {t(it.starterProgress, {
                done: view.doneCount,
                total: view.steps.length,
              })}
            </p>
          </div>
        </div>
        <ul className="lista-ingresso__passi">
          {view.steps.map((step) => {
            const classes = step.done
              ? "lista-ingresso__passo lista-ingresso__passo--fatto"
              : "lista-ingresso__passo";
            // The name starts with the visible text (title, hint, tag) and ends
            // with the state, so it always contains what is on screen.
            const visible = [step.title, step.hint, step.tag]
              .filter(Boolean)
              .join(" ");
            const name = `${visible}${step.done ? it.starterDone : it.starterTodo}`;
            const body = (
              <>
                <span className="lista-ingresso__tondo" aria-hidden="true">
                  <Icon name="check" size="s" />
                </span>
                <span className="lista-ingresso__testo">
                  <span className="lista-ingresso__titolo">{step.title}</span>
                  {step.hint ? (
                    <>
                      {" "}
                      <span className="lista-ingresso__sotto">{step.hint}</span>
                    </>
                  ) : null}
                  {step.tag ? (
                    <>
                      {" "}
                      <Tag>{step.tag}</Tag>
                    </>
                  ) : null}
                </span>
              </>
            );
            return (
              <li key={step.key}>
                {step.href ? (
                  <Link href={step.href} className={classes} aria-label={name}>
                    {body}
                  </Link>
                ) : (
                  <div className={classes} role="group" aria-label={name}>
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {view.allDone ? (
        <p className="lista-ingresso__fine">
          {desktop ? it.starterEndComputer : it.starterEndPhone}
        </p>
      ) : null}
    </section>
  );
}

function Word({
  children,
  together,
}: {
  children: ReactNode;
  together?: boolean;
}) {
  return (
    <span className={together ? "parola parola--insieme" : "parola"}>
      {children}
    </span>
  );
}

export function Summary({
  view,
  inviter,
  askForCalendar,
}: {
  view: SummaryView;
  /** Who sent the invitation; null if that person left the Nest */
  inviter: string | null;
  /** The person has no linked calendar: a second button leads to the page */
  askForCalendar: boolean;
}) {
  const tags = {
    w: (children: ReactNode) => <Word>{children}</Word>,
    f: (children: ReactNode) => <Word together>{children}</Word>,
  };
  const eventPart = view.event
    ? rich(
        it.summaryEvent,
        {
          when:
            view.event.when === "today" ? it.summaryToday : it.summaryTomorrow,
          title: view.event.title,
          time: view.event.time,
        },
        tags,
      )
    : null;
  // With the event before it, the sentence goes on in lower case.
  const lead = view.shopping === 1 ? it.summaryLeadOne : it.summaryLeadMany;
  const shoppingPart =
    view.shopping > 0
      ? rich(
          it.summaryShopping,
          {
            lead: eventPart ? lead : capitalize(lead),
            what:
              view.shopping === 1
                ? it.summaryThingOne
                : t(it.summaryThingMany, { count: view.shopping }),
          },
          tags,
        )
      : null;
  const nothing = !eventPart && !shoppingPart && view.free === null;
  return (
    <section
      className="scheda scheda--evidenza sintesi"
      aria-label={it.summaryLabel}
    >
      <p className="sintesi__sopra">
        {inviter ? (
          <span>{t(it.summaryFrom, { name: inviter })}</span>
        ) : (
          <span />
        )}
        <span>{it.summaryTag}</span>
      </p>
      <p className="sintesi__frase">
        {nothing ? (
          it.summaryNothing
        ) : (
          <>
            {eventPart}
            {eventPart && shoppingPart ? it.summaryAnd : null}
            {shoppingPart}
            {eventPart || shoppingPart ? "." : null}
            {(eventPart || shoppingPart) && view.free ? " " : null}
            {view.free ? rich(it.summaryFree, { day: view.free }, tags) : null}
          </>
        )}
      </p>
      <div className="sintesi__azioni">
        <Button href="/calendario" small>
          {it.summaryWeek}
        </Button>
        {askForCalendar ? (
          <Button href="/calendari-collegati" variant="secondary" small>
            {it.summaryLinkCalendar}
          </Button>
        ) : null}
      </div>
    </section>
  );
}

/* ---------- States ---------- */

/** Under the counts: a later reading failed, the page keeps what it has. */
export function UpdateFailed({
  at,
  retrying,
  onRetry,
}: {
  /** Epoch ms of the last reading that worked */
  at: number;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <Alert variant="errore" icon="triangle-alert">
      {t(it.updateFailed, { time: formatTime(at) })}{" "}
      <Button variant="link" loading={retrying} onClick={onRetry}>
        {it.retry}
      </Button>
    </Alert>
  );
}

/** Nothing could be read at all: in place of the counts and the blocks. */
export function LoadFailed({
  reason,
  retrying,
  onRetry,
}: {
  reason: ReadFailure;
  retrying: boolean;
  onRetry: () => void;
}) {
  const offline = reason === "network";
  return (
    <PageError
      title={it.errorTitle}
      text={offline ? it.errorOffline : it.errorGeneric}
      icon={offline ? "wifi-off" : "circle-alert"}
      retrying={retrying}
      onRetry={onRetry}
    />
  );
}

/** A row of the skeleton: circle and two bars, as tall as a real row. */
function SkeletonRow() {
  return (
    <div className="scheletro-oggi__riga">
      <Skeleton shape="cerchio" className="scheletro-oggi__cerchio" />
      <div className="scheletro-oggi__testo">
        <Skeleton className="scheletro-oggi__barra" />
        <Skeleton className="scheletro-oggi__barra-sotto" />
      </div>
    </div>
  );
}

/** The counts of the computer while loading: a dash over the label (06). */
export function CountsPlaceholder() {
  const labels = [
    it.countEvents.other,
    it.countTodos.other,
    it.countShopping.other,
  ];
  return (
    <ul className="conti" aria-hidden="true">
      {labels.map((label) => (
        <li key={label}>
          <span className="conti__conto">
            <span className="conti__numero">–</span>
            <span className="conti__etichetta">{label}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The two columns of the computer while loading (06). */
export function OggiSkeletonColumns() {
  const titleId = useId();
  const upcomingId = useId();
  return (
    <SkeletonGroup label={it.loading} className="scheletro-oggi__gruppo">
      <div className="colonne colonne--oggi oggi-pagina__colonne">
        <section aria-labelledby={titleId}>
          <div className="testa-giornata">
            <div className="testa-giornata__testo">
              <h2 className="testa-giornata__titolo" id={titleId}>
                {it.dayName}
              </h2>
            </div>
          </div>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </section>
        <div />
        <section className="prossimi-giorni" aria-labelledby={upcomingId}>
          <h2 className="prossimi-giorni__testa" id={upcomingId}>
            {it.upcomingTitle}
          </h2>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </section>
      </div>
    </SkeletonGroup>
  );
}
