/**
 * When to offer «Tieni … sulla Home» (#148, point 6). Kept in `localStorage`
 * as a preference of the device: numbers and instants only, no id, name or
 * mail, so it is not removed at sign-out.
 */

export const INVITE_STORAGE_KEY = "install-invite";

/** Two loads count as one visit when closer than this. */
export const VISIT_GAP_MS = 30 * 60 * 1000;
/** «Non adesso» postpones the invite by this. */
export const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
/** The invite comes from this visit on. */
export const FIRST_INVITE_VISIT = 3;

export type InviteState = {
  visits: number;
  /** Instant of the last load that was counted */
  lastVisitAt: number;
  /** Visit in which the invite already came up */
  shownVisit?: number;
  snoozedAt?: number;
  installedAt?: number;
};

const EMPTY: InviteState = { visits: 0, lastVisitAt: 0 };

const num = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/** The saved state; `null` when the storage cannot be read. */
export function readInviteState(): InviteState | null {
  try {
    const raw = window.localStorage.getItem(INVITE_STORAGE_KEY);
    const value = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
    return {
      ...EMPTY,
      visits: num(value?.visits) ?? 0,
      lastVisitAt: num(value?.lastVisitAt) ?? 0,
      shownVisit: num(value?.shownVisit),
      snoozedAt: num(value?.snoozedAt),
      installedAt: num(value?.installedAt),
    };
  } catch {
    return null;
  }
}

function write(patch: Partial<InviteState>): void {
  try {
    const current = readInviteState() ?? EMPTY;
    window.localStorage.setItem(
      INVITE_STORAGE_KEY,
      JSON.stringify({ ...current, ...patch }),
    );
  } catch {
    // Storage blocked: the visits are not kept and the invite never comes.
  }
}

/** The state after a load at `now`: a new visit only after the gap. Pure. */
export function withVisit(state: InviteState, now: number): InviteState {
  const gap = now - state.lastVisitAt;
  if (gap >= 0 && gap < VISIT_GAP_MS) return state;
  return { ...state, visits: state.visits + 1, lastVisitAt: now };
}

/** Whether the invite may come up in the current visit. Pure. */
export function canInvite(state: InviteState, now: number): boolean {
  if (state.installedAt !== undefined) return false;
  if (state.visits < FIRST_INVITE_VISIT) return false;
  if (state.shownVisit === state.visits) return false;
  return state.snoozedAt === undefined || now - state.snoozedAt >= SNOOZE_MS;
}

let counted = false;

/** Counts this load of the app, once per document. */
export function countVisitOnce(): void {
  if (counted) return;
  counted = true;
  const state = readInviteState();
  if (!state) return;
  write(withVisit(state, Date.now()));
}

export function markShown(): void {
  const state = readInviteState();
  if (state) write({ shownVisit: state.visits });
}

export function snoozeInvite(now: number): void {
  write({ snoozedAt: now });
}

export function markInstalled(now: number): void {
  write({ installedAt: now });
}
