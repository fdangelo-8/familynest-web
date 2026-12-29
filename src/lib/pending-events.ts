"use client";

/**
 * What waits on the phone, seen as events (#1199): the one place that turns an
 * entry of the queue (#691) into an event «in attesa», for every page that
 * shows events. Nothing here is written anywhere: the rows exist on the screen
 * only, and never enter the copy of Oggi.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { addDaysToDayKey, startOfDay } from "@/lib/datetime";
import type { FullEvent, HouseholdEvent } from "@/lib/household-events";
import {
  listPending,
  QUEUE_EVENT,
  sentEventOf,
  wasCancelled,
  type QueuedOp,
} from "@/lib/offline-queue";

/** An event still on the phone: `pendingId` is its entry in the queue. */
export type PendingEvent = FullEvent & {
  pendingId: string;
  key: string;
  /** When it was written: the order at the same start */
  createdAt: string;
};

export function toPendingEvent(op: QueuedOp): PendingEvent {
  const { params } = op;
  return {
    masked: false,
    id: `pending-${op.id}`,
    pendingId: op.id,
    key: `pending|${op.id}`,
    createdAt: op.createdAt,
    startsAt: params.p_starts_at,
    endsAt: params.p_ends_at,
    visibility: params.p_visibility,
    authorMemberId: op.meId,
    title: params.p_title,
    location: null,
    memberIds: [...(params.p_member_ids ?? [])],
    escortMemberId: params.p_escort_member_id ?? null,
    pickupMemberId: params.p_pickup_member_id ?? null,
    escortUndecided: params.p_escort_undecided === true,
    pickupUndecided: params.p_pickup_undecided === true,
    allDay: params.p_all_day === true,
  };
}

/** The people who left the Nest go; with nobody left, whoever wrote it stays. */
function withPeopleStillThere(
  event: PendingEvent,
  there: ReadonlySet<string>,
): PendingEvent {
  const still = (id: string | null | undefined) =>
    id && there.has(id) ? id : null;
  const memberIds = event.memberIds.filter((id) => there.has(id));
  return {
    ...event,
    memberIds:
      memberIds.length === 0 &&
      event.memberIds.length > 0 &&
      event.authorMemberId
        ? [event.authorMemberId]
        : memberIds,
    escortMemberId: still(event.escortMemberId),
    pickupMemberId: still(event.pickupMemberId),
  };
}

/**
 * The saved events with the waiting ones of `[from, to)` among them: by start,
 * after the saved ones at the same time. A repeated one is only the occurrence
 * it was written for. The order of the saved ones does not change.
 */
export function mergePending<T extends HouseholdEvent>(
  saved: readonly T[],
  pending: readonly PendingEvent[],
  period: { from: Date; to: Date },
  memberIds: readonly string[],
): (T | PendingEvent)[] {
  const there = new Set(memberIds);
  const time = (value: string) => new Date(value).getTime();
  const waiting = pending
    .filter(
      (event) =>
        time(event.startsAt) < period.to.getTime() &&
        time(event.endsAt) > period.from.getTime(),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const merged: (T | PendingEvent)[] = [...saved];
  for (const event of waiting) {
    const start = time(event.startsAt);
    const at = merged.findIndex((other) => time(other.startsAt) > start);
    merged.splice(
      at === -1 ? merged.length : at,
      0,
      withPeopleStillThere(event, there),
    );
  }
  return merged;
}

/** A dissolve of `--durata-rapida`, the only movement of these changes. */
export function fade(element: Element, from: 0 | 1): Animation | null {
  const style = getComputedStyle(element);
  // `--durata-rapida` is written in ms or in s, as the build leaves it.
  const value = style.getPropertyValue("--durata-rapida").trim();
  const duration = parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
  if (!(duration > 0) || typeof element.animate !== "function") return null;
  return element.animate([{ opacity: from }, { opacity: 1 - from }], {
    duration,
    easing: style.getPropertyValue("--curva").trim() || "ease",
    fill: "forwards",
  });
}

/** Fades the rows of entries taken back, refused or expired. */
async function fadeAway(ids: readonly string[]): Promise<void> {
  const animations = ids.flatMap((id) =>
    [...document.querySelectorAll(`[data-in-attesa="${CSS.escape(id)}"]`)]
      .map((element) => fade(element, 1))
      .filter((animation) => animation !== null),
  );
  await Promise.allSettled(animations.map((animation) => animation.finished));
}

/**
 * The events that wait, read on opening and at every change of the queue.
 * One that has just been sent stays until `saved`, the reading of the page,
 * holds what it created: never two rows of it, never a gap between them.
 */
export function usePendingEvents(
  saved: readonly HouseholdEvent[] | undefined,
): readonly PendingEvent[] {
  const [items, setItems] = useState<readonly PendingEvent[]>([]);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    let alive = true;
    let sequence = 0;
    const read = async () => {
      const mine = ++sequence;
      const queued = (await listPending("create_event")).map(toPendingEvent);
      if (!alive || mine !== sequence) return;
      const ids = new Set(queued.map((event) => event.pendingId));
      const gone = itemsRef.current.filter(
        (event) => !ids.has(event.pendingId),
      );
      const sent = gone.filter(
        (event) =>
          sentEventOf(event.pendingId) !== undefined &&
          !wasCancelled(event.pendingId),
      );
      const removed = gone.filter((event) => !sent.includes(event));
      if (removed.length > 0) {
        await fadeAway(removed.map((event) => event.pendingId));
        if (!alive || mine !== sequence) return;
      }
      const next = [...queued, ...sent];
      itemsRef.current = next;
      setItems(next);
    };
    const onChange = () => void read();
    window.addEventListener(QUEUE_EVENT, onChange);
    void read();
    return () => {
      alive = false;
      window.removeEventListener(QUEUE_EVENT, onChange);
    };
  }, []);

  const savedIds = useMemo(
    () =>
      new Set(
        saved?.flatMap((event) => (event.masked ? [] : [event.id])) ?? [],
      ),
    [saved],
  );
  // The same array while nothing changes: the pages build their models on it.
  const waiting = useMemo(
    () =>
      items.filter((event) => {
        const created = sentEventOf(event.pendingId);
        return created === undefined || !savedIds.has(created);
      }),
    [items, savedIds],
  );
  // The real row has taken its place: the entry is over, so that deleting the
  // event later cannot bring the row back.
  if (waiting.length !== items.length) setItems(waiting);
  return waiting;
}

/**
 * The reading of a period with what waits in it. Nothing is added to a period
 * never read.
 */
export function useEntryWithPending<
  E extends { events: (HouseholdEvent & { key: string })[] },
>(
  entry: E | undefined,
  firstDay: string,
  days: number,
  members: readonly { id: string }[] | undefined,
): E | undefined {
  const pending = usePendingEvents(entry?.events);
  return useMemo(() => {
    if (!entry) return undefined;
    if (pending.length === 0) return entry;
    return {
      ...entry,
      events: mergePending(
        entry.events,
        pending,
        {
          from: startOfDay(firstDay),
          to: startOfDay(addDaysToDayKey(firstDay, days)),
        },
        members?.map((member) => member.id) ?? [],
        // A waiting event has its `key` too, like the ones read.
      ) as E["events"],
    };
  }, [entry, pending, firstDay, days, members]);
}
