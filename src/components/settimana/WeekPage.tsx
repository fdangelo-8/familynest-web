"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { weekAnnouncement } from "@/components/calendario-settimana/model";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import { Alert } from "@/components/ui/Alert/Alert";
import { usePageSearchParams } from "@/components/ui/AppFrame/usePageSearchParams";
import { ErrorMain } from "@/components/ui/AppFrame/ErrorMain";
import { Button } from "@/components/ui/Button/Button";
import { EmptyState } from "@/components/ui/EmptyState/EmptyState";
import { Icon } from "@/components/ui/Icon/Icon";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { SectionSwitcher } from "@/components/ui/SegmentedControl/SectionSwitcher";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import {
  addDaysToDayKey,
  formatDayRange,
  formatMonthParam,
  formatTime,
  getWeekDays,
  parseWeekParam,
  startOfDay,
  toDayKey,
} from "@/lib/datetime";
import { cx } from "@/components/ui/cx";
import { t, toLower } from "@/lib/i18n";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { DaySection } from "./DaySection";
import { Lanes } from "./Lanes";
import { it } from "./messages/it";
import {
  buildLanes,
  buildWeek,
  defaultLaneDay,
  weekArrangement,
  withInitials,
} from "./model";
import { useWeekData } from "./useWeekData";

const EMPTY_MEMBERS: never[] = [];

function LoadingBody() {
  return (
    <SkeletonGroup className="settimana__caricamento">
      {[3, 2].map((rows) => (
        <div key={rows} className="settimana__scheletro-giorno">
          <Skeleton shape="testo-corto" />
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className="settimana__scheletro-riga">
              <Skeleton shape="cerchio" />
              <div className="settimana__scheletro-barre">
                <Skeleton shape="testo" />
                <Skeleton shape="testo-corto" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </SkeletonGroup>
  );
}

function WeekContent({ nowMs }: { nowMs: number }) {
  const searchParams = usePageSearchParams();
  const filter = useCalendarFilter();

  const todayKey = toDayKey(nowMs);
  const weekKey = toDayKey(
    parseWeekParam(searchParams.get("settimana"), nowMs),
  );
  const weekDays = useMemo(() => getWeekDays(weekKey), [weekKey]);
  const containsToday = weekDays.some((day) => day.key === todayKey);

  const { entry, roster, failed, retrying, retry } = useWeekData(weekKey);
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
  const arrangement = weekArrangement({
    wide: false,
    lens: "nest",
    choice: filter.mode,
  });

  const [openDays, setOpenDays] = useState<ReadonlySet<string>>(new Set());
  const [laneChoice, setLaneChoice] = useState<{
    week: string;
    key: string;
  } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const model = useMemo(
    () =>
      entry
        ? buildWeek({
            weekKey,
            events: entry.events,
            overlaps: entry.overlaps,
            members: people,
            meId,
            chosen,
            todayKey,
            nowMs,
          })
        : null,
    [entry, weekKey, people, meId, chosen, todayKey, nowMs],
  );
  const lanes = useMemo(
    () =>
      entry && model
        ? buildLanes({
            weekKey,
            events: entry.events,
            members: people,
            chosen,
            evenings: model.evenings,
            showTogether: model.togetherShown,
          })
        : [],
    [entry, model, weekKey, people, chosen],
  );

  const laneDay =
    laneChoice?.week === weekKey &&
    weekDays.some((day) => day.key === laneChoice.key)
      ? laneChoice.key
      : defaultLaneDay(weekKey, todayKey);

  const range = formatDayRange(
    startOfDay(weekKey),
    startOfDay(addDaysToDayKey(weekKey, 6)),
  );
  const showAlert = failed && entry !== undefined;
  // No reading ever worked on this page: the whole page is in error. After
  // one worked, a week that cannot be read gets its own notice.
  const showPageError = failed && entry === undefined && roster === null;
  const showWeekError = failed && entry === undefined && roster !== null;
  const loading = !failed && entry === undefined;
  const weekEmpty = model !== null && model.totalCount === 0;
  const filterEmpty =
    model !== null && model.totalCount > 0 && model.visibleCount === 0;

  const dayLinkKey = arrangement === "corsie" ? laneDay : weekDays[0]?.key;
  const switcherItems = [
    {
      key: "giorno",
      label: it.viewDay,
      href: `/calendario/giorno?giorno=${
        containsToday && arrangement !== "corsie" ? todayKey : dayLinkKey
      }`,
    },
    { key: "settimana", label: it.viewWeek, href: "/calendario" },
    {
      key: "mese",
      label: it.viewMonth,
      href: `/calendario/mese?mese=${formatMonthParam(startOfDay(weekKey))}`,
    },
  ];

  const go = (delta: number) => {
    const next = addDaysToDayKey(weekKey, 7 * delta);
    window.history.pushState(null, "", `/calendario?settimana=${next}`);
    setAnnouncement(weekAnnouncement(next));
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  // The alert and the error go away while the focus was on «Riprova»: the
  // focus would be lost, so it goes to the title.
  const hadRetry = useRef(false);
  useEffect(() => {
    const hasRetry = showAlert || showPageError || showWeekError;
    if (
      hadRetry.current &&
      !hasRetry &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      headingRef.current?.focus();
    }
    hadRetry.current = hasRetry;
  }, [showAlert, showPageError, showWeekError]);

  if (showPageError) {
    return <ErrorMain onRetry={retry} retrying={retrying} />;
  }

  const retryButton = (
    <Button variant="link" loading={retrying} onClick={retry}>
      {baseIt.retry}
    </Button>
  );
  // «Riprova» sits in the sentence, as in the plate (cb1-07).
  const alert = showAlert ? (
    <Alert variant="errore" icon="wifi-off">
      {t(it.updateFailed, { time: formatTime(entry?.readAt ?? nowMs) })}{" "}
      {retryButton}
    </Alert>
  ) : null;
  const weekError = showWeekError ? (
    <Alert variant="errore" icon="wifi-off">
      {it.weekFailed} {retryButton}
    </Alert>
  ) : null;

  // The week with nothing in it (cb1-06): a bare icon, a title and a phrase.
  const emptyState = weekEmpty ? (
    <div className="settimana__vuoto" data-testid="settimana-vuota">
      <Icon name="calendar" size="l" />
      <h2 className="settimana__vuoto-titolo">{it.emptyTitle}</h2>
      <p className="settimana__vuoto-testo">
        {t(it.emptyText, {
          range: toLower(weekAnnouncement(weekKey).replace(/^Settimana /, "")),
        })}
      </p>
    </div>
  ) : filterEmpty && model ? (
    <EmptyState
      large
      title={t(filterIt.freeWeekTitle, {
        who: describeWhoForTitle(people, chosen, meId),
      })}
      text={t(filterIt.freeWeekText, {
        who: describeWhoForText(people, chosen, meId),
        others: formatOthersCount(model.totalCount),
      })}
      actions={
        <Button variant="secondary" full href="/aggiungi">
          {it.addEvent}
        </Button>
      }
    />
  ) : null;

  const toggleDay = (dayKey: string) =>
    setOpenDays((current) => {
      const next = new Set(current);
      if (next.has(dayKey)) next.delete(dayKey);
      else next.add(dayKey);
      return next;
    });

  const laneDayModel = model?.days.find((day) => day.key === laneDay);
  let body = null;
  if (model && !weekEmpty) {
    if (arrangement === "corsie") {
      body = (
        <>
          <Lanes
            days={weekDays}
            lanes={lanes}
            tableCaption={t(it.lanesTableCaption, {
              week: toLower(weekAnnouncement(weekKey)),
            })}
            selectedKey={laneDay}
            onSelect={(key) => setLaneChoice({ week: weekKey, key })}
          />
          {filterEmpty ? (
            emptyState
          ) : laneDayModel ? (
            <DaySection
              model={laneDayModel}
              open
              alwaysOpen
              onToggle={toggleDay}
            />
          ) : null}
        </>
      );
    } else if (filterEmpty) {
      body = emptyState;
    } else {
      body = (
        <div className="settimana__giorni">
          {model.days.map((day) => (
            <DaySection
              key={day.key}
              model={
                showAlert && day.isToday
                  ? {
                      ...day,
                      info: t(it.daySaved, {
                        time: formatTime(entry?.readAt ?? nowMs),
                      }),
                    }
                  : day
              }
              open={openDays.has(day.key)}
              onToggle={toggleDay}
            />
          ))}
        </div>
      );
    }
  } else if (weekEmpty) {
    body = emptyState;
  }

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div className="settimana">
        <div className="contenitore-selettore">
          <SectionSwitcher
            aria-label={it.viewLabel}
            items={switcherItems}
            current="settimana"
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
            {range}
          </h1>
          <div className="periodo__frecce">
            <IconButton
              icon="chevron-left"
              aria-label={it.previousWeek}
              className="btn-icona--nudo"
              onClick={() => go(-1)}
            />
            <IconButton
              icon="chevron-right"
              aria-label={it.nextWeek}
              className="btn-icona--nudo"
              onClick={() => go(1)}
            />
            <Link
              href="/aggiungi"
              className="btn-icona btn-icona--pieno"
              aria-label={baseIt.shell.newEvent}
            >
              <Icon name="plus" size="l" />
            </Link>
          </div>
        </div>
        <FilterRow
          people={people}
          chosen={chosen}
          loading={roster === null}
          onAll={filter.chooseAll}
          onToggle={(id) => filter.toggle(id, rosterIds)}
        />
        <div className={cx("settimana__modo", model === null && "is-nascosto")}>
          <p
            className="settimana__descrizione"
            aria-live="polite"
            data-testid="descrizione-filtro"
          >
            {roster === null
              ? ""
              : describeFilter(people, chosen, meId, filter.mode)}
          </p>
          <Button
            variant="link"
            onClick={() =>
              filter.setMode(filter.mode === "corsie" ? "elenco" : "corsie")
            }
          >
            {filter.mode === "corsie" ? filterIt.seeList : filterIt.seeLanes}
          </Button>
        </div>
        {model !== null && !weekEmpty ? (
          <Button
            variant="quieto"
            small
            className="settimana__manda"
            icon="message-circle"
            href={`/calendario/messaggio?settimana=${weekKey}`}
          >
            {it.sendWeek}
          </Button>
        ) : null}
        {alert}
        {loading ? <LoadingBody /> : null}
        {weekError}
        {body}
        <div role="status" className="visivamente-nascosto">
          {announcement}
        </div>
      </div>
    </main>
  );
}

/** Calendario · Settimana (`/calendario`). The week and the clock are the browser's. */
export function WeekPage() {
  const nowMs = useNowMinute();
  if (nowMs === 0) {
    return (
      <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
        <SkeletonGroup className="settimana">
          <Skeleton shape="titolo" />
          <Skeleton shape="riga" />
          <Skeleton shape="riga" />
        </SkeletonGroup>
      </main>
    );
  }
  return <WeekContent nowMs={nowMs} />;
}
