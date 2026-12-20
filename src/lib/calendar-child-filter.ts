/**
 * Opens the calendar with the people filter on one child only (issue #860,
 * RC-1 of A14 #547, rule of A4 #537: the ids of the people never leave the
 * memory of the page).
 *
 * The id lives only in this module: never in the address (no `?`), never in
 * `localStorage` or `sessionStorage`, never on the server. The calendar reads
 * it once: `takeCalendarChild` gives it back and empties the module. The
 * filter then lives in the state of `CalendarFilterProvider`, so it lasts
 * until the page is loaded again (then it is «Tutti») or the person leaves
 * the calendar.
 */

/** Where the child's own events are seen: the week (A4). */
export const CALENDAR_HREF = "/calendario";

/**
 * How long a left id waits for the calendar to open. After that it is
 * forgotten, so a navigation that never happened cannot filter a calendar
 * opened much later.
 */
export const CALENDAR_CHILD_TTL_MS = 10_000;

let pending: { id: string; until: number } | null = null;

/** The part of the Next.js router this function needs. */
export type CalendarRouter = { push: (href: string) => void };

/** Leaves the id for the next opening of the calendar. An empty id leaves nothing. */
export function setCalendarChild(id: string, now: number = Date.now()): void {
  pending = id === "" ? null : { id, until: now + CALENDAR_CHILD_TTL_MS };
}

/** Reads the id left by `setCalendarChild` once, and empties the module. */
export function takeCalendarChild(now: number = Date.now()): string | null {
  const handoff = pending;
  pending = null;
  return handoff && now <= handoff.until ? handoff.id : null;
}

/** Throws away an id nobody read. */
export function dropCalendarChild(): void {
  pending = null;
}

/**
 * Opens `/calendario` (the week) with the filter on `childId` only. The
 * address stays `/calendario`: the id goes only through memory.
 */
export function openCalendarForChild(
  router: CalendarRouter,
  childId: string,
): void {
  setCalendarChild(childId);
  router.push(CALENDAR_HREF);
}
