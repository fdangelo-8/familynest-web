"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useFramePathname } from "@/components/ui/AppFrame/useFramePathname";
import { Chip } from "@/components/ui/Chip/Chip";
import { ChipScroll } from "@/components/ui/Chip/ChipScroll";
import { cx } from "@/components/ui/cx";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import { it as baseIt } from "@/lib/i18n/messages/it";
import { takeCalendarChild } from "@/lib/calendar-child-filter";
import { memberColorClass } from "@/lib/member-colors";
import { it } from "./messages/it";
import { toggleChosen, type DayView, type FilterMode } from "./model";

/**
 * The state of the calendar that outlives a page (#537, §6): the people filter
 * and the way of seeing the week. It lives in memory in the layout of the app
 * (above the template that starts a page over when it is shown again, so a
 * layout of `/calendario` would lose it): it stays when the person goes from
 * Giorno to Settimana, Mese or the message, and when the week changes; it
 * goes back to «Tutti» and the list when the person leaves the calendar (a
 * sheet over the page does not count) or loads the page again. It never goes
 * in the address, in `localStorage` or in `sessionStorage`: the ids of the
 * people stay in memory.
 */

/** True for `/calendario` and every page below it (the message too). */
function isCalendarPath(pathname: string): boolean {
  return pathname === "/calendario" || pathname.startsWith("/calendario/");
}

const START: {
  chosen: readonly string[];
  mode: FilterMode;
  dayView: DayView;
} = {
  chosen: [],
  mode: "elenco",
  dayView: "auto",
};

type CalendarFilterState = {
  /** The ids chosen, as the person made the choices; empty means «Tutti» */
  chosen: readonly string[];
  mode: FilterMode;
  /**
   * How the day is seen (#538, rule 1): `auto` until the person changes the
   * view; back to `auto` at every change of the filter.
   */
  dayView: DayView;
  /** Tap on a person of the Nest (`rosterIds`: the Nest, in its order) */
  toggle: (id: string, rosterIds: readonly string[]) => void;
  /** Tap on «Tutti» */
  chooseAll: () => void;
  /** The ids ticked in «Chi vedo» (A4c, #671); empty means «Tutti» */
  setChosen: (ids: readonly string[]) => void;
  setMode: (mode: FilterMode) => void;
  setDayView: (view: DayView) => void;
};

const CalendarFilterContext = createContext<CalendarFilterState | null>(null);

export function CalendarFilterProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(START);
  const { chosen, mode, dayView } = state;

  // Leaving the calendar loses the filter (a sheet over a page is not leaving).
  const framePath = useFramePathname();
  if (
    !isCalendarPath(framePath) &&
    (state.chosen.length > 0 ||
      state.mode !== START.mode ||
      state.dayView !== START.dayView)
  ) {
    setState(START);
  }

  // A child chosen elsewhere (A14, #860): when the calendar opens, the filter
  // starts on that child only. The id is read once from memory, never from the
  // address or the storage; reloading the page starts over from «Tutti».
  const onCalendar = isCalendarPath(framePath);
  useEffect(() => {
    if (!onCalendar) return;
    const childId = takeCalendarChild();
    if (childId === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads a one-shot value from memory, not from props or state
    setState((current) => ({ ...current, chosen: [childId], dayView: "auto" }));
  }, [onCalendar]);

  // A change of the filter loses the choice of the day view (#538, rule 1).
  const toggle = useCallback((id: string, rosterIds: readonly string[]) => {
    setState((current) => ({
      ...current,
      chosen: toggleChosen(current.chosen, id, rosterIds),
      dayView: "auto",
    }));
  }, []);
  const chooseAll = useCallback(
    () => setState((current) => ({ ...current, chosen: [], dayView: "auto" })),
    [],
  );
  const setChosen = useCallback(
    (ids: readonly string[]) =>
      setState((current) => ({ ...current, chosen: ids, dayView: "auto" })),
    [],
  );
  const setMode = useCallback(
    (next: FilterMode) => setState((current) => ({ ...current, mode: next })),
    [],
  );
  const setDayView = useCallback(
    (next: DayView) => setState((current) => ({ ...current, dayView: next })),
    [],
  );

  const value = useMemo(
    () => ({
      chosen,
      mode,
      dayView,
      toggle,
      chooseAll,
      setChosen,
      setMode,
      setDayView,
    }),
    [chosen, mode, dayView, toggle, chooseAll, setChosen, setMode, setDayView],
  );
  return (
    <CalendarFilterContext.Provider value={value}>
      {children}
    </CalendarFilterContext.Provider>
  );
}

export function useCalendarFilter(): CalendarFilterState {
  const value = useContext(CalendarFilterContext);
  if (!value) {
    throw new Error(
      "useCalendarFilter must be used inside the calendar layout",
    );
  }
  return value;
}

export type FilterPerson = {
  id: string;
  name: string;
  color: MemberColor;
  /** Two letters when someone shares the first one (`memberInitials`) */
  initials: string;
};

const SKELETON_COUNT = 6;

/**
 * «Chi vedi»: «Tutti» and one circle for each person and animal, in the order
 * of the Nest (`.scelta-persone__pallino`, F4b). With «Tutti» pressed the
 * circles are full and without a ring; with a filter the ones not chosen are
 * soft and the chosen ones have the ring. The line scrolls when the circles
 * do not fit (`ChipScroll`). Without people yet, six skeleton circles.
 */
export function FilterRow({
  people,
  chosen,
  loading,
  onAll,
  onToggle,
}: {
  people: readonly FilterPerson[];
  /** The ids chosen, already cleaned (`effectiveChosen`); empty means «Tutti» */
  chosen: readonly string[];
  loading: boolean;
  onAll: () => void;
  onToggle: (id: string) => void;
}) {
  const all = chosen.length === 0;
  return (
    <ChipScroll
      aria-label={it.groupLabel}
      className={cx("filtro-persone", all && "filtro-persone--tutti")}
      data-testid="filtro-persone"
    >
      <Chip pressed={all} onClick={onAll} data-testid="filtro-tutti">
        {it.everyone}
      </Chip>
      {loading ? (
        <>
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <Skeleton key={index} shape="cerchio" />
          ))}
          <VisuallyHidden>{baseIt.loading}</VisuallyHidden>
        </>
      ) : (
        people.map((person) => (
          <button
            key={person.id}
            type="button"
            className={cx(
              "scelta-persone__pallino",
              memberColorClass(person.color),
            )}
            aria-pressed={chosen.includes(person.id)}
            aria-label={person.name}
            // The letters are drawn by CSS from this attribute, so the name
            // of the button stays the name of the person.
            data-initials={person.initials}
            onClick={() => onToggle(person.id)}
          />
        ))
      )}
    </ChipScroll>
  );
}
