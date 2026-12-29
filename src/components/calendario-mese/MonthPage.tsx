"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  FilterRow,
  useCalendarFilter,
} from "@/components/calendario-filtro/CalendarFilter";
import { effectiveChosen } from "@/components/calendario-filtro/model";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import { CalendarOfflineNotice } from "@/components/offline/CalendarOfflineNotice";
import type { Member } from "@/components/calendario/model";
import { withInitials } from "@/components/settimana/model";
import { it as weekIt } from "@/components/settimana/messages/it";
import { Alert } from "@/components/ui/Alert/Alert";
import { ErrorMain } from "@/components/ui/AppFrame/ErrorMain";
import { usePageSearchParams } from "@/components/ui/AppFrame/usePageSearchParams";
import { Button } from "@/components/ui/Button/Button";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { SectionSwitcher } from "@/components/ui/SegmentedControl/SectionSwitcher";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { useShellLayout } from "@/lib/breakpoints";
import { useOnline } from "@/lib/connection";
import {
  formatTime,
  getMonthGridDays,
  getMonthStartKey,
  getNextMonthKey,
  getPreviousMonthKey,
  getWeekStartKey,
  parseMonthParam,
  startOfDay,
  toDayKey,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { ChosenDay } from "./ChosenDay";
import { MonthGrid, MonthLegend } from "./MonthGrid";
import { it } from "./messages/it";
import {
  buildChosenDay,
  buildMonthCells,
  defaultChoice,
  monthTitle,
  monthTitleParts,
} from "./model";
import { useMonthData } from "./useMonthData";

const EMPTY_MEMBERS: readonly Member[] = [];
const PATH = "/calendario/mese";
const TITLE_ID = "mese-titolo";

/** Under the grid while the month is read: a day with its rows (ap1-27). */
function LoadingBody() {
  return (
    <SkeletonGroup className="settimana__caricamento">
      <div className="settimana__scheletro-giorno">
        <Skeleton shape="testo-corto" />
        {[0, 1].map((index) => (
          <div key={index} className="settimana__scheletro-riga">
            <Skeleton shape="cerchio" />
            <div className="settimana__scheletro-barre">
              <Skeleton shape="testo" />
              <Skeleton shape="testo-corto" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}

function MonthContent({ nowMs }: { nowMs: number }) {
  const searchParams = usePageSearchParams();
  const filter = useCalendarFilter();

  const todayKey = toDayKey(nowMs);
  const todayMonth = getMonthStartKey(todayKey);
  // The month without an address parameter is the one of the day the page was
  // opened: it does not slide by itself at midnight.
  const [fallbackMonth] = useState(todayMonth);
  const monthKey = parseMonthParam(
    searchParams.get("mese"),
    startOfDay(fallbackMonth),
  );

  // One reading per month: the grid, from its Monday to its Sunday (28 to 42 days).
  const gridDays = useMemo(() => getMonthGridDays(monthKey), [monthKey]);
  const { entry, roster, failed, noAnswer, retrying, retry } = useMonthData(
    gridDays[0]?.key ?? monthKey,
    gridDays.length,
  );
  const computer = useShellLayout() !== "telefono";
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

  // The chosen day is decided when the month opens and then stays (a change
  // of filter or the clock do not move it).
  const [choice, setChoice] = useState(() => ({
    monthKey,
    dayKey: defaultChoice(monthKey, todayKey),
    touched: false,
  }));
  if (choice.monthKey !== monthKey) {
    setChoice({
      monthKey,
      dayKey: defaultChoice(monthKey, todayKey),
      touched: false,
    });
  }
  const chosenKey =
    choice.monthKey === monthKey
      ? choice.dayKey
      : defaultChoice(monthKey, todayKey);

  const [announcedMonth, setAnnouncedMonth] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const cells = useMemo(
    () =>
      buildMonthCells({
        monthKey,
        events: entry?.events ?? null,
        overlaps: entry?.overlaps ?? [],
        occasions: entry?.occasions ?? [],
        schoolDaysOff: entry?.schoolDaysOff ?? [],
        members: people,
        meId,
        chosen,
        todayKey,
        nowMs,
      }),
    [monthKey, entry, people, meId, chosen, todayKey, nowMs],
  );
  const chosenCell = cells.find((cell) => cell.day.key === chosenKey);
  const chosenModel = useMemo(
    () =>
      entry
        ? buildChosenDay({
            dayKey: chosenKey,
            events: entry.events,
            overlaps: entry.overlaps,
            occasions: entry.occasions,
            schoolDaysOff: entry.schoolDaysOff,
            members: people,
            meId,
            chosen,
            todayKey,
            nowMs,
          })
        : null,
    [entry, chosenKey, people, meId, chosen, todayKey, nowMs],
  );

  const showPageError = failed && entry === undefined && roster === null;
  const showMonthError = failed && entry === undefined && roster !== null;
  // On the phone «Senza rete» takes the place of the red notice (#1199).
  const offline =
    !computer && entry !== undefined && (!online || (failed && noAnswer));
  const showAlert = failed && entry !== undefined && !offline;
  const loading = !failed && entry === undefined;

  // The alert goes away while the focus was on «Riprova»: the focus would be
  // lost, so it goes to the title.
  const hadRetry = useRef(false);
  useEffect(() => {
    const hasRetry = showAlert || showPageError || showMonthError;
    if (
      hadRetry.current &&
      !hasRetry &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      headingRef.current?.focus();
    }
    hadRetry.current = hasRetry;
  }, [showAlert, showPageError, showMonthError]);

  if (showPageError) {
    return <ErrorMain onRetry={retry} retrying={retrying} />;
  }

  const goTo = (key: string) => {
    window.history.pushState(null, "", `${PATH}?mese=${key.slice(0, 7)}`);
    setAnnouncedMonth(key);
  };

  const switcherItems = [
    {
      key: "giorno",
      label: weekIt.viewDay,
      href: `/calendario/giorno?giorno=${chosenKey}`,
    },
    {
      key: "settimana",
      label: weekIt.viewWeek,
      href: `/calendario?settimana=${getWeekStartKey(chosenKey)}`,
    },
    { key: "mese", label: weekIt.viewMonth, href: PATH },
  ];

  const retryButton = (
    <Button variant="link" loading={retrying} onClick={retry}>
      {baseIt.retry}
    </Button>
  );
  // «Riprova» sits in the sentence, as in the week and in the day.
  const alert = showAlert ? (
    <Alert variant="errore" icon="triangle-alert">
      {t(it.updateFailed, { time: formatTime(entry?.readAt ?? nowMs) })}{" "}
      {retryButton}
    </Alert>
  ) : showMonthError ? (
    <Alert variant="errore" icon="triangle-alert">
      {it.monthFailed} {retryButton}
    </Alert>
  ) : null;

  const title = monthTitleParts(monthKey);
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div className="mese">
        <div className="contenitore-selettore">
          <SectionSwitcher
            aria-label={weekIt.viewLabel}
            items={switcherItems}
            current="mese"
            className="selettore--vista"
          />
        </div>
        <div className="periodo">
          <h1
            id={TITLE_ID}
            className="settimana__intervallo"
            tabIndex={-1}
            ref={headingRef}
          >
            {title.month} <span className="periodo__anno">{title.year}</span>
          </h1>
          <div className="periodo__frecce">
            <IconButton
              icon="chevron-left"
              aria-label={it.previousMonth}
              className="btn-icona--nudo"
              onClick={() => goTo(getPreviousMonthKey(monthKey))}
            />
            <IconButton
              icon="chevron-right"
              aria-label={it.nextMonth}
              className="btn-icona--nudo"
              onClick={() => goTo(getNextMonthKey(monthKey))}
            />
          </div>
        </div>
        <FilterRow
          people={people}
          chosen={chosen}
          loading={roster === null}
          onAll={filter.chooseAll}
          onToggle={(id) => filter.toggle(id, rosterIds)}
        />
        {computer ? null : <CalendarOfflineNotice show={offline} />}
        {alert}
        <MonthGrid
          labelledBy={TITLE_ID}
          cells={cells}
          meId={meId}
          chosenKey={chosenKey}
          showChosen={entry !== undefined || choice.touched}
          onChoose={(dayKey) => setChoice({ monthKey, dayKey, touched: true })}
        />
        {entry !== undefined ? <MonthLegend /> : null}
        {loading ? <LoadingBody /> : null}
        {chosenCell && !loading ? (
          <ChosenDay
            day={chosenCell.day}
            inMonth={chosenCell.inMonth}
            model={chosenModel}
          />
        ) : null}
        <div role="status" className="visivamente-nascosto">
          {announcedMonth === monthKey && entry ? monthTitle(monthKey) : ""}
        </div>
      </div>
    </main>
  );
}

/** Calendario · Mese (`/calendario/mese`). The month and the clock are the browser's. */
export function MonthPage() {
  const nowMs = useNowMinute();
  if (nowMs === 0) {
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        <SkeletonGroup className="mese">
          <Skeleton shape="titolo" />
          <Skeleton shape="riga" />
          <Skeleton shape="riga" />
        </SkeletonGroup>
      </main>
    );
  }
  return <MonthContent nowMs={nowMs} />;
}
