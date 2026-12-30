"use client";

import { useState, type ReactNode, type Ref } from "react";
import { useRouter } from "next/navigation";
import { checkChosen } from "@/components/calendario-filtro/model";
import { it as weekIt } from "@/components/settimana/messages/it";
import { overlapKeysOf, type WeekPerson } from "@/components/settimana/model";
import type { WeekEntry } from "@/components/settimana/useWeekData";
import { usePageShortcuts } from "@/components/ui/AppFrame/Shortcuts";
import type { SectionSwitcherItem } from "@/components/ui/SegmentedControl/SectionSwitcher";
import { PageError } from "@/components/ui/PageError/PageError";
import type { FreeEvening } from "@/lib/calendar";
import {
  formatMonthParam,
  formatWeekParam,
  getWeekDays,
  startOfDay,
} from "@/lib/datetime";
import { t, toLower } from "@/lib/i18n";
import type { BlockPropsOf } from "./hooks";
import { useViewKeys } from "./hooks";
import { LanesTable, togetherSentence, type LaneRow } from "./LanesTable";
import { it } from "./messages/it";
import { MessageWindow } from "./MessageWindow";
import { personItems, type CalItem } from "./model";
import { ViewBar, type PeoplePicker } from "./ViewBar";
import { WeekGrid, type WeekColumn } from "./WeekGrid";

/** From this width of the content the people are circles in a row (§3.2). */
const FACES_REM = 70;
/** Under this width the weekend is two strips (§4.4). */
const FULL_WEEK_REM = 52;
/** Columns of the grid besides the days, in px (hours column, two strips). */
const HOURS_PX = 52;
const STRIPS_PX = 88;

export type WeekComputerInput = {
  weekKey: string;
  entry: WeekEntry | undefined;
  people: readonly WeekPerson[];
  meId: string | null;
  chosen: readonly string[];
  lens: "io" | "nest";
  todayKey: string;
};

export type WeekItems = {
  columns: WeekColumn[];
  rows: LaneRow[];
  /** The openable items in the order of the content (Tab) */
  ordered: CalItem[];
};

/** The blocks of the week: what I have («Io») or one row for each person. */
export function buildWeekItems(input: WeekComputerInput): WeekItems {
  const { weekKey, entry, people, meId, chosen, lens } = input;
  const days = getWeekDays(weekKey);
  const itemsOf = (person: WeekPerson) => {
    const ctx = {
      events: entry?.events ?? [],
      rides: entry?.rides ?? [],
      overlapKeys: overlapKeysOf(entry?.overlaps ?? [], [person.id]),
      person,
      meId,
    };
    return days.map((day) => ({ day, ...personItems(ctx, day) }));
  };
  if (lens === "io") {
    const me = people.find((person) => person.id === meId);
    const columns = me
      ? itemsOf(me)
      : days.map((day) => ({ day, timed: [], allDay: [] }));
    return {
      columns,
      rows: [],
      ordered: [
        ...columns.flatMap((column) => column.allDay),
        ...columns.flatMap((column) => column.timed),
      ],
    };
  }
  const shown =
    chosen.length === 0
      ? people
      : people.filter((person) => chosen.includes(person.id));
  const rows = shown.map((person) => ({
    person,
    cells: itemsOf(person).map((day) => [...day.allDay, ...day.timed]),
  }));
  return {
    columns: [],
    rows,
    ordered: rows.flatMap((row) => row.cells.flat()),
  };
}

/** ← → T 1 2 3 and their rows in the window of «?». */
export function usePeriodShortcuts(keys: Parameters<typeof useViewKeys>[0]) {
  const letters = useViewKeys(keys, it.keyToday);
  usePageShortcuts([
    { key: "←", label: it.shortcutPrevious },
    { key: "→", label: it.shortcutNext },
    ...(letters
      ? [
          { key: it.keyToday, label: it.shortcutToday },
          { key: "1", label: it.shortcutDay },
          { key: "2", label: it.shortcutWeek },
          { key: "3", label: it.shortcutMonth },
        ]
      : []),
    { key: "↑", label: it.shortcutEventPrevious },
    { key: "↓", label: it.shortcutEventNext },
  ]);
}

export type WeekComputerProps = WeekComputerInput & {
  items: WeekItems;
  rem: number;
  nowMs: number;
  range: string;
  headingRef: Ref<HTMLHeadingElement>;
  loading: boolean;
  /** The first reading failed: the error takes the place of the area */
  firstFailed: boolean;
  retrying: boolean;
  retry: () => void;
  /** Notice above the bar */
  alert: ReactNode;
  /** Rows «in ritardo» of the linked calendars, under the notice (#1113) */
  delays: ReactNode;
  evenings: ReadonlyMap<string, FreeEvening>;
  /** Box of the empty week, or of the empty filter */
  weekEmpty: boolean;
  filterEmpty: ReactNode;
  emptyText: ReactNode;
  panelOpen: boolean;
  blockProps: BlockPropsOf;
  onGo: (weeks: number) => void;
  onToday: () => void;
  onToggle: (id: string) => void;
  onChosen: (ids: readonly string[]) => void;
};

/** Calendario · Settimana on the computer (A4c, #671). */
export function WeekComputer(props: WeekComputerProps) {
  const router = useRouter();
  const {
    weekKey,
    entry,
    people,
    meId,
    chosen,
    lens,
    todayKey,
    items,
    rem,
    nowMs,
    loading,
    panelOpen,
  } = props;
  const days = getWeekDays(weekKey);
  const containsToday = days.some((day) => day.key === todayKey);
  const [sending, setSending] = useState(false);
  // The weekend opened from a strip lasts while the panel (or the week) does.
  const [opened, setOpened] = useState<string | null>(null);
  const openKey = `${weekKey}|${panelOpen ? "pannello" : ""}`;
  const narrow = panelOpen || rem < FULL_WEEK_REM;
  const strips = lens === "io" && narrow && opened !== openKey;
  const rosterIds = people.map((person) => person.id);

  const viewDay = containsToday ? todayKey : weekKey;
  const dayHref = `/calendario/giorno?giorno=${viewDay}`;
  const monthHref = `/calendario/mese?mese=${formatMonthParam(startOfDay(weekKey))}`;
  usePeriodShortcuts({
    previous: () => props.onGo(-1),
    next: () => props.onGo(1),
    today: props.onToday,
    day: () => router.push(dayHref),
    week: () => {},
    month: () => router.push(monthHref),
  });

  const switcher: SectionSwitcherItem[] = [
    { key: "giorno", label: weekIt.viewDay, href: dayHref },
    { key: "settimana", label: weekIt.viewWeek, href: "/calendario" },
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
          compact: rem < FACES_REM,
          onToggle: props.onToggle,
          onCheck: (id) => props.onChosen(checkChosen(chosen, id, rosterIds)),
        };

  // Room for parts side by side, 44 px each at least.
  const gridPx = rem * 16;
  const columnPx = strips
    ? (gridPx - HOURS_PX - STRIPS_PX) / 5
    : (gridPx - HOURS_PX) / 7;
  const slots = Math.min(4, Math.max(2, Math.floor(columnPx / 44)));

  const sentence =
    loading || lens === "io" ? null : togetherSentence(days, props.evenings);

  const area = props.firstFailed ? (
    <PageError onRetry={props.retry} retrying={props.retrying} />
  ) : lens === "io" ? (
    <WeekGrid
      weekKey={weekKey}
      columns={items.columns}
      evenings={props.evenings}
      todayKey={todayKey}
      nowMs={nowMs}
      loading={loading}
      strips={strips}
      onOpenWeekend={() => setOpened(openKey)}
      slots={slots}
      blockProps={props.blockProps}
      empty={
        props.weekEmpty ? (
          <div
            className="calendario-computer__vuoto"
            data-testid="settimana-vuota"
          >
            {props.emptyText}
          </div>
        ) : null
      }
    />
  ) : (
    <>
      {props.weekEmpty ? (
        <div
          className="calendario-computer__vuoto calendario-computer__vuoto--solo"
          data-testid="settimana-vuota"
        >
          {props.emptyText}
        </div>
      ) : (
        <LanesTable
          days={days}
          rows={items.rows}
          todayKey={todayKey}
          caption={t(it.lanesCaption, {
            week: toLower(props.range),
          })}
          loading={loading}
          blockProps={props.blockProps}
        />
      )}
      {sentence ? (
        <p className="calendario-computer__insieme">{sentence}</p>
      ) : null}
      {props.filterEmpty}
    </>
  );

  return (
    <>
      {props.alert}
      {props.delays}
      <ViewBar
        title={props.range}
        headingRef={props.headingRef}
        previousLabel={weekIt.previousWeek}
        nextLabel={weekIt.nextWeek}
        onPrevious={() => props.onGo(-1)}
        onNext={() => props.onGo(1)}
        onToday={props.onToday}
        send={{ icon: lens === "io", onClick: () => setSending(true) }}
        picker={picker}
        switcher={switcher}
        current="settimana"
      />
      {area}
      {sending ? (
        <MessageWindow
          startKey={weekKey}
          currentKey={formatWeekParam(nowMs)}
          saved={
            entry
              ? {
                  weekKey,
                  // What still waits on the phone is not part of a message.
                  events: entry.events.filter(
                    (event) => event.masked || !event.pendingId,
                  ),
                  members: people,
                  readAt: entry.readAt,
                }
              : null
          }
          onClose={() => setSending(false)}
        />
      ) : null}
    </>
  );
}
