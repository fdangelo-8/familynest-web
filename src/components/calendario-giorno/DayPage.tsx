"use client";

import Link from "next/link";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  FilterRow,
  useCalendarFilter,
} from "@/components/calendario-filtro/CalendarFilter";
import {
  describeFilter,
  describeWhoForText,
  describeWhoForTitle,
  effectiveChosen,
  formatOthersCount,
} from "@/components/calendario-filtro/model";
import { it as filterIt } from "@/components/calendario-filtro/messages/it";
import { LinkedCalendarDelays } from "@/components/calendario/LinkedCalendarDelays";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import { DayComputer } from "@/components/calendario-computer/DayComputer";
import { CalendarOfflineNotice } from "@/components/offline/CalendarOfflineNotice";
import { useShellLayout } from "@/lib/breakpoints";
import { useOnline } from "@/lib/connection";
import { it as weekIt } from "@/components/settimana/messages/it";
import { withInitials } from "@/components/settimana/model";
import { Alert } from "@/components/ui/Alert/Alert";
import { ErrorMain } from "@/components/ui/AppFrame/ErrorMain";
import { usePageSearchParams } from "@/components/ui/AppFrame/usePageSearchParams";
import { AvatarStack } from "@/components/ui/AvatarStack/AvatarStack";
import { Button } from "@/components/ui/Button/Button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { SectionSwitcher } from "@/components/ui/SegmentedControl/SectionSwitcher";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import {
  addDaysToDayKey,
  formatDayNumber,
  formatMonthParam,
  formatTime,
  formatWeekday,
  getCalendarDay,
  getWeekDays,
  getWeekStartKey,
  isValidDayKey,
  startOfDay,
  toDayKey,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { DayGrid } from "./DayGrid";
import { it } from "./messages/it";
import {
  GRID_HOURS,
  buildDay,
  dayAnnouncement,
  dayMeta,
  emptyDayText,
  openingHour,
  othersNothingText,
  resolveDayView,
  visiblePeople,
} from "./model";
import { useDayData } from "./useDayData";

const EMPTY_MEMBERS: never[] = [];
const PATH = "/calendario/giorno";

/**
 * Opens the area (never the page) at an hour: the line of that hour sits just
 * under the heads of the columns, or at the top when the day is together.
 */
function scrollToHour(view: HTMLElement, hour: number) {
  if (hour <= 0) {
    view.scrollTop = 0;
    return;
  }
  const area = view.querySelector<HTMLElement>(".area-orari");
  if (!area) return;
  const head = view.querySelector<HTMLElement>(".giorno-persone__testa");
  const hourHeight = area.offsetHeight / GRID_HOURS;
  const areaTop =
    area.getBoundingClientRect().top -
    view.getBoundingClientRect().top +
    view.scrollTop;
  const gap = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--space-2"),
  );
  // Without the heads the label of the hour (centred on its line) needs a
  // little room above the line to be seen whole.
  const slack = head
    ? 0
    : parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--space-1",
        ),
      ) || 0;
  view.scrollTop = Math.max(
    0,
    areaTop +
      hour * hourHeight -
      (head?.offsetHeight ?? 0) -
      (gap || 0) -
      slack,
  );
}

function LoadingBody({ hour }: { hour: number }) {
  // The area with its lines and hours, two blocks of scheleton inside.
  const viewRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (viewRef.current) scrollToHour(viewRef.current, hour);
  }, [hour]);
  return (
    <SkeletonGroup>
      <div
        ref={viewRef}
        className="vista-giorno vista-giorno--giorno"
        data-testid="giorno-scheletro"
      >
        <div className="giorno-persone giorno-persone--giorno persone-1">
          <div className="giorno-persone__corpo">
            <div className="colonna-ore" aria-hidden="true">
              {Array.from({ length: GRID_HOURS }, (_, index) => (
                <span key={index} className="colonna-ore__ora">
                  {8 + index}:00
                </span>
              ))}
            </div>
            <div className="area-orari ore-15">
              <Skeleton
                shape="blocco"
                className="da-9-00 per-1 col-1 largo-1 parte-2-1"
              />
              <Skeleton
                shape="blocco"
                className="da-9-00 per-1-5 col-1 largo-1 parte-2-2"
              />
            </div>
          </div>
        </div>
      </div>
    </SkeletonGroup>
  );
}

function DayContent({ nowMs }: { nowMs: number }) {
  const searchParams = usePageSearchParams();
  const filter = useCalendarFilter();

  const todayKey = toDayKey(nowMs);
  const rawDay = searchParams.get("giorno");
  const dayKey = rawDay !== null && isValidDayKey(rawDay) ? rawDay : todayKey;
  const isToday = dayKey === todayKey;
  const day = useMemo(() => getCalendarDay(dayKey), [dayKey]);

  const { entry, roster, failed, noAnswer, retrying, retry } =
    useDayData(dayKey);
  const online = useOnline();
  const people = useMemo(
    () => withInitials(roster?.members ?? EMPTY_MEMBERS),
    [roster],
  );
  const meId = roster?.meId ?? null;
  const rosterIds = useMemo(() => people.map((person) => person.id), [people]);
  const chosen = useMemo(
    () => effectiveChosen(filter.chosen, rosterIds),
    [filter.chosen, rosterIds],
  );
  const { view, canSwitch } = resolveDayView({
    count: visiblePeople(people, chosen).length,
    chosenCount: chosen.length,
    choice: filter.dayView,
  });

  const model = useMemo(
    () =>
      entry
        ? buildDay({
            day,
            events: entry.events,
            overlaps: entry.overlaps,
            members: people,
            meId,
            chosen,
            view,
            todayKey,
            nowMs,
          })
        : null,
    [entry, day, people, meId, chosen, view, todayKey, nowMs],
  );

  const [announcedKey, setAnnouncedKey] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);

  // «Senza rete» takes the place of the red notice (#1199). This is the day of
  // the phone: the computer has its own.
  const offline = entry !== undefined && (!online || (failed && noAnswer));
  const showAlert = failed && entry !== undefined && !offline;
  // No reading ever worked on this page: the whole page is in error. After one
  // worked, a day that cannot be read gets its own notice.
  const showPageError = failed && entry === undefined && roster === null;
  const showDayError = failed && entry === undefined && roster !== null;
  const loading = !failed && entry === undefined;
  const allEmpty =
    model !== null && chosen.length === 0 && model.totalCount === 0;
  const filterEmpty =
    model !== null && chosen.length > 0 && model.visibleCount === 0;
  const inGrid = model !== null ? model.entries.length > 0 : false;
  const showGrid = model !== null && !allEmpty && !filterEmpty && inGrid;

  const hour = openingHour({
    isToday,
    nowMs,
    dayKey,
    firstQuarter: model?.firstQuarter ?? null,
  });

  // Opening: the area is already scrolled when it is drawn. The page does not
  // scroll, and a change of view does not move the area.
  const hourRef = useRef(hour);
  // Kept in a layout effect declared first: the one below reads the hour of
  // this very render (the first block arrives with the data).
  useLayoutEffect(() => {
    hourRef.current = hour;
  });
  // The heads of the columns come and go with the view: the opening hour is
  // set again so that its line stays under them (spec 2.2).
  const viewKey = model ? `${model.view}-${model.columns.length}` : "";
  useLayoutEffect(() => {
    if (viewRef.current) scrollToHour(viewRef.current, hourRef.current);
  }, [dayKey, showGrid, viewKey]);

  // The alert and the error go away while the focus was on «Riprova»: the
  // focus would be lost, so it goes to the title.
  const hadRetry = useRef(false);
  useEffect(() => {
    const hasRetry = showAlert || showPageError || showDayError;
    if (
      hadRetry.current &&
      !hasRetry &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      headingRef.current?.focus();
    }
    hadRetry.current = hasRetry;
  }, [showAlert, showPageError, showDayError]);

  if (showPageError) {
    return <ErrorMain onRetry={retry} retrying={retrying} />;
  }

  const goTo = (key: string) => {
    window.history.pushState(null, "", `${PATH}?giorno=${key}`);
    setAnnouncedKey(key);
  };

  const weekKey = getWeekStartKey(dayKey);
  const switcherItems = [
    {
      key: "giorno",
      label: weekIt.viewDay,
      href: `${PATH}?giorno=${dayKey}`,
    },
    {
      key: "settimana",
      label: weekIt.viewWeek,
      href: `/calendario?settimana=${weekKey}`,
    },
    {
      key: "mese",
      label: weekIt.viewMonth,
      href: `/calendario/mese?mese=${formatMonthParam(startOfDay(dayKey))}`,
    },
  ];

  const meta =
    showAlert && isToday
      ? t(it.metaTodaySaved, { time: formatTime(entry?.readAt ?? nowMs) })
      : dayMeta(dayKey, todayKey);

  const retryButton = (
    <Button variant="link" loading={retrying} onClick={retry}>
      {baseIt.retry}
    </Button>
  );
  // «Riprova» sits in the sentence, as in the week (cb1-07).
  const alert = showAlert ? (
    <Alert variant="errore" icon="wifi-off">
      {t(weekIt.updateFailed, { time: formatTime(entry?.readAt ?? nowMs) })}{" "}
      {retryButton}
    </Alert>
  ) : null;
  const dayError = showDayError ? (
    <Alert variant="errore" icon="wifi-off">
      {it.dayFailed} {retryButton}
    </Alert>
  ) : null;

  const addHref = `/aggiungi?giorno=${dayKey}`;
  let empty = null;
  if (allEmpty) {
    // The day with nothing in it (cb1-06): a bare icon, a title and a phrase.
    empty = (
      <div className="settimana__vuoto" data-testid="giorno-vuoto">
        <Icon name="calendar" size="l" />
        <h2 className="settimana__vuoto-titolo">{it.emptyTitle}</h2>
        <p className="settimana__vuoto-testo">
          {t(it.emptyText, { text: emptyDayText(dayKey, todayKey) })}
        </p>
      </div>
    );
  } else if (filterEmpty && model) {
    const who = describeWhoForTitle(people, chosen, meId);
    const feminine = dayKey === getWeekDays(dayKey)[6]?.key;
    const others =
      model.totalCount > 0
        ? t(it.othersHave, { count: formatOthersCount(model.totalCount) })
        : othersNothingText(people, chosen);
    // The free day with a filter (`un-giorno-libero`): icon, title, phrase and
    // a secondary button.
    empty = (
      <div className="settimana__vuoto" data-testid="giorno-libero">
        <Icon name="calendar-heart" size="l" />
        <h2 className="settimana__vuoto-titolo">
          {t(feminine ? it.freeDayTitleFeminine : it.freeDayTitle, {
            day: formatWeekday(day.start),
            who,
          })}
        </h2>
        <p className="settimana__vuoto-testo">
          {t(it.freeDayText, {
            who: describeWhoForText(people, chosen, meId),
            others,
          })}
        </p>
        <Button variant="secondary" full href={addHref}>
          {weekIt.addEvent}
        </Button>
      </div>
    );
  }

  const allDay =
    model && model.allDay.length > 0 ? (
      <div className="giorno__tutto-il-giorno">
        <span>{weekIt.allDay}</span>
        <div>
          {model.allDay.map((item) => {
            const classes = cx(
              "blocco-orario",
              "blocco-orario--giorno",
              item.colorClass,
            );
            const content = (
              <>
                <span className="blocco-orario__titolo">{item.title}</span>
                {item.dots.length > 0 ? (
                  <AvatarStack size="blocco" people={item.dots} />
                ) : null}{" "}
                <VisuallyHidden>{item.extra}</VisuallyHidden>
              </>
            );
            // Still on the phone (#1199): nothing to open.
            return item.href === null ? (
              <div
                key={item.key}
                className={classes}
                data-in-attesa={item.pendingId}
              >
                {content}
              </div>
            ) : (
              <Link key={item.key} href={item.href} className={classes}>
                {content}
              </Link>
            );
          })}
        </div>
      </div>
    ) : null;

  const grid =
    showGrid && model ? (
      <div
        ref={viewRef}
        className="vista-giorno vista-giorno--giorno"
        role="region"
        aria-label={it.regionLabel}
        tabIndex={0}
      >
        <DayGrid
          model={model}
          dayKey={dayKey}
          nowMs={nowMs}
          isToday={isToday}
        />
      </div>
    ) : null;

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div className="giorno">
        {/* Tapping «Giorno» on the day page goes back to today (CA-3). The
            pressed voice is the button inside; the click bubbles from it. */}
        <div className="contenitore-selettore">
          <SectionSwitcher
            onCurrentClick={() => goTo(todayKey)}
            aria-label={weekIt.viewLabel}
            items={switcherItems}
            current="giorno"
            className="selettore--vista"
          />
        </div>
        <div className="periodo">
          <h1
            className="settimana__intervallo"
            tabIndex={-1}
            ref={headingRef}
            data-testid="intervallo"
          >
            {formatDayNumber(day.start)}
            {meta ? (
              <>
                {" "}
                <span className="giorno__meta">{meta}</span>
              </>
            ) : null}
          </h1>
          <div className="periodo__frecce">
            <IconButton
              icon="chevron-left"
              aria-label={it.previousDay}
              className="btn-icona--nudo"
              onClick={() => goTo(addDaysToDayKey(dayKey, -1))}
            />
            <IconButton
              icon="chevron-right"
              aria-label={it.nextDay}
              className="btn-icona--nudo"
              onClick={() => goTo(addDaysToDayKey(dayKey, 1))}
            />
            <Link
              href={addHref}
              className="btn-icona btn-icona--pieno"
              aria-label={baseIt.shell.newEvent}
            >
              <Icon name="plus" size="l" />
            </Link>
          </div>
        </div>
        {/* The filter scrolls sideways (overflow), so as a child of the flex
            column it would shrink when the area takes the room: its box keeps
            the height of its content. */}
        <div>
          <FilterRow
            people={people}
            chosen={chosen}
            loading={roster === null}
            onAll={filter.chooseAll}
            onToggle={(id) => filter.toggle(id, rosterIds)}
          />
        </div>
        <div className="settimana__modo">
          {roster === null ? <Skeleton shape="testo-corto" /> : null}
          <p
            className="settimana__descrizione"
            aria-live="polite"
            data-testid="descrizione-filtro"
          >
            {roster === null ? "" : describeFilter(people, chosen, meId, view)}
          </p>
          {canSwitch && !allEmpty ? (
            <Button
              variant="link"
              onClick={() =>
                filter.setDayView(view === "colonne" ? "insieme" : "colonne")
              }
            >
              {view === "colonne" ? filterIt.seeTogether : filterIt.seeColumns}
            </Button>
          ) : null}
        </div>
        <CalendarOfflineNotice show={offline} />
        {alert}
        {dayError}
        <LinkedCalendarDelays
          accounts={entry?.delays}
          people={people}
          chosen={chosen}
          lastDayKey={dayKey}
          nowMs={nowMs}
        />
        {loading ? <LoadingBody hour={hour} /> : null}
        {allDay}
        {empty}
        {grid}
        <div role="status" className="visivamente-nascosto">
          {announcedKey === dayKey && model
            ? dayAnnouncement(dayKey, model.visibleCount)
            : ""}
        </div>
      </div>
    </main>
  );
}

/** Calendario · Giorno (`/calendario/giorno`). The day and the clock are the browser's. */
export function DayPage() {
  const nowMs = useNowMinute();
  // The computer has its own day, one column for each person (A4c, #671).
  const computer = useShellLayout() !== "telefono";
  if (nowMs !== 0 && computer) return <DayComputer />;
  if (nowMs === 0) {
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        <SkeletonGroup className="giorno">
          <Skeleton shape="titolo" />
          <Skeleton shape="riga" />
          <Skeleton shape="riga" />
        </SkeletonGroup>
      </main>
    );
  }
  return <DayContent nowMs={nowMs} />;
}
