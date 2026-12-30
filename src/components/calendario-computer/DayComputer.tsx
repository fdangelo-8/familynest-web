"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { useRouter } from "next/navigation";
import { useCalendarFilter } from "@/components/calendario-filtro/CalendarFilter";
import {
  checkChosen,
  describeWhoForText,
  describeWhoForTitle,
  effectiveChosen,
  formatOthersCount,
} from "@/components/calendario-filtro/model";
import { it as dayIt } from "@/components/calendario-giorno/messages/it";
import {
  buildColumns,
  dayAnnouncement,
  emptyDayText,
  othersNothingText,
  visiblePeople,
} from "@/components/calendario-giorno/model";
import { LinkedCalendarDelays } from "@/components/calendario/LinkedCalendarDelays";
import { NowLine } from "@/components/calendario/NowLine";
import { useNowMinute } from "@/components/calendario/useNowMinute";
import { EventDetailPanel } from "@/components/impegni/EventDetailPanel";
import { useEventPanelAddress } from "@/components/impegni/useEventPanelAddress";
import { it as weekIt } from "@/components/settimana/messages/it";
import {
  overlapKeysOf,
  togetherShown,
  withInitials,
} from "@/components/settimana/model";
import { useWeekData } from "@/components/settimana/useWeekData";
import { Alert } from "@/components/ui/Alert/Alert";
import { usePageSearchParams } from "@/components/ui/AppFrame/usePageSearchParams";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { useLens } from "@/components/ui/Lens/Lens";
import { PageError } from "@/components/ui/PageError/PageError";
import type { SectionSwitcherItem } from "@/components/ui/SegmentedControl/SectionSwitcher";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { computeFreeEvenings } from "@/lib/calendar";
import {
  addDaysToDayKey,
  formatDayNumber,
  formatMonthParam,
  formatTime,
  getCalendarDay,
  getWeekDays,
  getWeekStartKey,
  isValidDayKey,
  startOfDay,
  toDayKey,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { memberColorClass } from "@/lib/member-colors";
import { ColumnBlocks } from "./Blocks";
import { useBlocks, useContentRem } from "./hooks";
import { it } from "./messages/it";
import { panelEntries, personItems, type CalItem } from "./model";
import { schoolBands } from "./school";
import { SchoolBand } from "./SchoolBand";
import { useSchoolData } from "./useSchoolData";
import { ViewBar, type PeoplePicker } from "./ViewBar";
import { usePeriodShortcuts } from "./WeekComputer";
import { AllDayEntry, HOURS, Together, hoursOfNow } from "./WeekGrid";

const PATH = "/calendario/giorno";
const FACES_REM = 70;
/** Width of the hours column, and the least width of a person, in px */
const HOURS_PX = 52;

function DayContent({ nowMs }: { nowMs: number }) {
  const router = useRouter();
  const searchParams = usePageSearchParams();
  const filter = useCalendarFilter();
  const [lens] = useLens();
  const [setMain, rem] = useContentRem();
  const address = useEventPanelAddress(PATH);

  const todayKey = toDayKey(nowMs);
  const rawDay = searchParams.get("giorno");
  const dayKey = rawDay !== null && isValidDayKey(rawDay) ? rawDay : todayKey;
  const isToday = dayKey === todayKey;
  const day = useMemo(() => getCalendarDay(dayKey), [dayKey]);

  const { entry, roster, failed, retrying, retry } = useWeekData(dayKey, {
    days: 1,
    rides: true,
  });
  const people = useMemo(() => withInitials(roster?.members ?? []), [roster]);
  const meId = roster?.meId ?? null;
  const rosterIds = useMemo(() => people.map((person) => person.id), [people]);
  const chosen = useMemo(
    () => effectiveChosen(filter.chosen, rosterIds),
    [filter.chosen, rosterIds],
  );

  // One column for each person seen; in «Io» only mine.
  const columns = useMemo(() => {
    const seen =
      lens === "io"
        ? people.filter((person) => person.id === meId)
        : visiblePeople(people, chosen);
    return buildColumns(seen, meId).map((column) => ({
      ...column,
      ...personItems(
        {
          events: entry?.events ?? [],
          rides: entry?.rides ?? [],
          overlapKeys: overlapKeysOf(entry?.overlaps ?? [], [column.person.id]),
          person: column.person,
          meId,
        },
        day,
      ),
    }));
  }, [lens, people, meId, chosen, entry, day]);
  const ordered: CalItem[] = [
    ...columns.flatMap((column) => column.allDay),
    ...columns.flatMap((column) => column.timed),
  ];
  const blocks = useBlocks(address, ordered);

  // «Scuola» behind the children's columns (#1104): background only, so it
  // is not among the items of the columns.
  const { school, reload: reloadSchool } = useSchoolData(
    dayKey,
    lens === "nest",
  );
  const bands = useMemo(
    () =>
      schoolBands(
        school,
        entry?.events ?? [],
        columns
          .filter((column) => column.person.kind === "child")
          .map((column) => column.person.id),
        day,
      ),
    [school, entry, columns, day],
  );
  const schoolRead = school !== undefined;
  const retryAll = () => {
    reloadSchool();
    retry();
  };

  // «Liberi insieme», from tonight on, in the columns of the adults.
  const evening = useMemo(() => {
    if (!entry || !togetherShown(people, lens === "io" ? [] : chosen)) {
      return null;
    }
    const adults = people.filter((person) => person.kind === "adult");
    const found = computeFreeEvenings(
      getWeekDays(dayKey).filter((value) => value.key === dayKey),
      adults.map((person) => person.id),
      entry.events,
    ).get(dayKey);
    if (!found || dayKey < todayKey) return null;
    if (dayKey === todayKey && found.end.getTime() <= nowMs) return null;
    return found;
  }, [entry, people, lens, chosen, dayKey, todayKey, nowMs]);

  const [announcedKey, setAnnouncedKey] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const showAlert = failed && entry !== undefined;
  const firstFailed = failed && entry === undefined;
  const loading = !failed && entry === undefined;

  const count = new Set(
    ordered.flatMap((item) => {
      const id = item.open?.id ?? item.pendingId;
      return id ? [id] : [];
    }),
  ).size;
  const nothing =
    !loading && !firstFailed && entry !== undefined && ordered.length === 0;
  const allEmpty = nothing && entry.events.length === 0;
  const filterEmpty =
    nothing && !allEmpty && lens === "nest" && chosen.length > 0;

  // Columns all of adults: one «Liberi insieme» across them (rule 7 of A5).
  const allAdults =
    columns.length >= 2 &&
    columns.every((column) => column.person.kind === "adult");

  // Opening of the area (rule 9 of A5): today three whole hours before now,
  // never before 8:00; other days the hour of the first block, or 8:00.
  const firstQuarter = [
    ...columns.flatMap((column) => column.timed),
    ...bands.values(),
  ].reduce((first, item) => Math.min(first, item.from), 96);
  const blockHour = firstQuarter === 96 ? 8 : Math.floor(firstQuarter / 4);
  const nowHour = Math.max(8, Math.floor(hoursOfNow(nowMs)) - 3);
  // The area scrolls there each time it is put on the page (first reading,
  // «Riprova» after the page error, loading of another day) and when the day
  // changes on the same area: the clock, the panel, the width of the window
  // and the filter leave it where it is.
  const openAtRef = useRef(8);
  useLayoutEffect(() => {
    openAtRef.current = isToday ? nowHour : blockHour;
  }, [isToday, nowHour, blockHour]);
  // The area that is on the page now: it changes at each mount.
  const [mounted, setMounted] = useState<HTMLDivElement | null>(null);
  const areaRef = useRef<HTMLDivElement | null>(null);
  const setArea = useCallback((node: HTMLDivElement | null) => {
    areaRef.current = node;
    setMounted(node);
  }, []);
  // Where the area was last put: the school may arrive after the events, and
  // it must not move an area the user has scrolled meanwhile.
  const placedRef = useRef<{
    area: HTMLDivElement;
    day: string;
    top: number;
  } | null>(null);
  useLayoutEffect(() => {
    const area = areaRef.current;
    const body = area?.querySelector<HTMLElement>(".giorno-computer__colonna");
    if (!area || !body) return;
    const placed = placedRef.current;
    if (
      placed?.area === area &&
      placed.day === dayKey &&
      area.scrollTop !== placed.top
    ) {
      return;
    }
    area.scrollTop = openAtRef.current * (body.offsetHeight / 24);
    // Read back: the browser rounds it and stops it at the end.
    placedRef.current = { area, day: dayKey, top: area.scrollTop };
  }, [mounted, dayKey, loading, schoolRead]);

  // The alert goes away while the focus was on «Riprova»: to the title.
  const hadRetry = useRef(false);
  useEffect(() => {
    const hasRetry = showAlert || firstFailed;
    if (
      hadRetry.current &&
      !hasRetry &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      headingRef.current?.focus();
    }
    hadRetry.current = hasRetry;
  }, [showAlert, firstFailed]);

  const goTo = (key: string, arrow?: "precedente" | "successivo") => {
    const url = `${PATH}?giorno=${key}`;
    if (address.target) {
      // The panel closes first, without a new step of history.
      blocks.focusAfterClose(
        arrow ? `[data-testid="periodo-${arrow}"]` : "#contenuto",
      );
      window.history.replaceState(null, "", url);
    } else {
      window.history.pushState(null, "", url);
    }
    setAnnouncedKey(key);
  };
  const previous = () => goTo(addDaysToDayKey(dayKey, -1), "precedente");
  const next = () => goTo(addDaysToDayKey(dayKey, 1), "successivo");
  const today = () => {
    if (dayKey !== todayKey) goTo(todayKey);
  };

  const weekKey = getWeekStartKey(dayKey);
  const weekHref = `/calendario?settimana=${weekKey}`;
  const monthHref = `/calendario/mese?mese=${formatMonthParam(startOfDay(dayKey))}`;
  usePeriodShortcuts({
    previous,
    next,
    today,
    day: () => {},
    week: () => router.push(weekHref),
    month: () => router.push(monthHref),
  });

  const switcher: SectionSwitcherItem[] = [
    { key: "giorno", label: weekIt.viewDay, href: `${PATH}?giorno=${dayKey}` },
    { key: "settimana", label: weekIt.viewWeek, href: weekHref },
    { key: "mese", label: weekIt.viewMonth, href: monthHref },
  ];
  const picker: PeoplePicker =
    lens === "io"
      ? {
          kind: "me",
          person: people.find((person) => person.id === meId) ?? null,
        }
      : {
          kind: "nest",
          people,
          chosen,
          compact: rem !== null && rem < FACES_REM,
          onToggle: (id) => filter.toggle(id, rosterIds),
          onCheck: (id) => filter.setChosen(checkChosen(chosen, id, rosterIds)),
        };

  // Parts side by side inside one column, 44 px each at least.
  const columnPx = ((rem ?? 60) * 16 - HOURS_PX) / Math.max(1, columns.length);
  const slots = Math.min(4, Math.max(2, Math.floor(columnPx / 44)));

  // With a band the day is not free; the box waits to know it.
  const noBox = !schoolRead || bands.size > 0;
  let emptyBox = null;
  if (allEmpty && !noBox) {
    emptyBox = (
      <>
        <h2 className="settimana__vuoto-titolo">{dayIt.emptyTitle}</h2>
        <p className="settimana__vuoto-testo">
          {t(dayIt.emptyText, { text: emptyDayText(dayKey, todayKey) })}
        </p>
      </>
    );
  } else if (filterEmpty && !noBox) {
    const who = describeWhoForTitle(people, chosen, meId);
    const feminine = dayKey === getWeekDays(dayKey)[6]?.key;
    emptyBox = (
      <>
        <h2 className="settimana__vuoto-titolo">
          {t(feminine ? dayIt.freeDayTitleFeminine : dayIt.freeDayTitle, {
            day: formatDayNumber(day.start).split(" ")[0] ?? "",
            who,
          })}
        </h2>
        <p className="settimana__vuoto-testo">
          {t(dayIt.freeDayText, {
            who: describeWhoForText(people, chosen, meId),
            others:
              entry.events.length > 0
                ? t(dayIt.othersHave, {
                    count: formatOthersCount(entry.events.length),
                  })
                : othersNothingText(people, chosen),
          })}
        </p>
        <Button variant="secondary" full href={`/aggiungi?giorno=${dayKey}`}>
          {weekIt.addEvent}
        </Button>
      </>
    );
  }

  const addHere = (event: MouseEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    router.push(`/aggiungi?giorno=${dayKey}`);
  };
  const hasAllDay = columns.some((column) => column.allDay.length > 0);

  const grid = (
    <div
      ref={setArea}
      className="giorno-computer"
      role="region"
      aria-label={it.dayRegion}
      tabIndex={0}
    >
      <div className="giorno-computer__teste">
        <div className="giorno-computer__riga">
          <div className="giorno-computer__lato" aria-hidden="true" />
          {columns.map((column) => (
            <div key={column.person.id} className="giorno-computer__testa">
              <Avatar
                name={column.person.name}
                color={column.person.color}
                initials={column.person.initials}
                size="pila"
                nameShown
              />
              <span className="giorno-computer__nome">{column.label}</span>
            </div>
          ))}
        </div>
        {hasAllDay ? (
          <div className="giorno-computer__riga">
            <span className="giorno-computer__lato giorno-computer__lato--nome">
              <VisuallyHidden>{weekIt.allDay}</VisuallyHidden>
            </span>
            {columns.map((column) => (
              <div key={column.person.id} className="giorno-computer__intera">
                {column.allDay.map((item) => (
                  <AllDayEntry
                    key={item.key}
                    item={item}
                    blockProps={blocks.props}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div className="giorno-computer__riga">
        <div className="giorno-computer__lato colonna-ore" aria-hidden="true">
          {HOURS.map((value) => (
            <span key={value} className="colonna-ore__ora">
              {value}
            </span>
          ))}
        </div>
        <div className="giorno-computer__colonne">
          {columns.map((column) => (
            <div
              key={column.person.id}
              className="giorno-computer__colonna ore-24 persone-1"
              data-testid={`colonna-${column.person.name}`}
              onDoubleClick={addHere}
            >
              {loading ? (
                <Skeleton
                  shape="blocco"
                  className="col-1 largo-1 posto ora-9 quarto-0 dura-1 dura-q-0"
                />
              ) : (
                <>
                  {/* Behind everything else of the column */}
                  <SchoolBand
                    name={column.person.name}
                    colorClass={memberColorClass(column.person.color)}
                    band={bands.get(column.person.id)}
                  />
                  {/* First, so a block grown by its text stays on top */}
                  {evening && !allAdults && column.person.kind === "adult" ? (
                    <Together evening={evening} below={column.timed} />
                  ) : null}
                  <ColumnBlocks
                    items={column.timed}
                    slots={slots}
                    day={day}
                    blockProps={blocks.props}
                  />
                </>
              )}
            </div>
          ))}
          {evening && allAdults && !loading ? (
            <Together
              evening={evening}
              below={columns.flatMap((column) => column.timed)}
              all={{
                count: columns.length,
                people: columns.map((column) => column.person),
              }}
            />
          ) : null}
          {isToday && !loading ? (
            <NowLine
              hours={hoursOfNow(nowMs)}
              label={t(weekIt.nowLabel, { time: formatTime(nowMs) })}
            />
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      ref={setMain}
      className="pagina pagina-desktop calendario-computer calendario-computer--ore"
    >
      {showAlert ? (
        <Alert variant="errore" icon="wifi-off">
          {t(weekIt.updateFailed, {
            time: formatTime(entry?.readAt ?? nowMs),
          })}{" "}
          <Button variant="link" loading={retrying} onClick={retryAll}>
            {baseIt.retry}
          </Button>
        </Alert>
      ) : null}
      <LinkedCalendarDelays
        accounts={entry?.delays}
        people={people}
        chosen={lens === "io" ? (meId ? [meId] : []) : chosen}
        lastDayKey={dayKey}
        nowMs={nowMs}
      />
      <ViewBar
        title={formatDayNumber(day.start)}
        headingRef={headingRef}
        previousLabel={dayIt.previousDay}
        nextLabel={dayIt.nextDay}
        onPrevious={previous}
        onNext={next}
        onToday={today}
        picker={picker}
        switcher={switcher}
        current="giorno"
        onCurrent={today}
      />
      {firstFailed ? (
        <PageError onRetry={retryAll} retrying={retrying} />
      ) : (
        <div className="calendario-computer__area">
          {loading ? (
            <SkeletonGroup className="calendario-computer__area">
              {grid}
            </SkeletonGroup>
          ) : (
            grid
          )}
          {emptyBox ? (
            <div
              className="calendario-computer__vuoto"
              data-testid={allEmpty ? "giorno-vuoto" : "giorno-libero"}
            >
              {emptyBox}
            </div>
          ) : null}
        </div>
      )}
      <div role="status" className="visivamente-nascosto">
        {announcedKey === dayKey && !loading
          ? dayAnnouncement(dayKey, count)
          : ""}
      </div>
      {address.target ? (
        <EventDetailPanel
          target={address.target}
          entries={panelEntries(ordered)}
          onStep={address.open}
          onClose={address.close}
          returnFocus={blocks.returnFocus}
        />
      ) : null}
    </main>
  );
}

/** Calendario · Giorno on the computer (A4c, #671). */
export function DayComputer() {
  const nowMs = useNowMinute();
  return nowMs === 0 ? null : <DayContent nowMs={nowMs} />;
}
