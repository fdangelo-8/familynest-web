import type { HouseholdEvent } from "@/lib/household-events";

/**
 * «C'entra» (#537, §1): the one rule of the people filter of the calendar,
 * also used by Giorno and Mese (A5, A6). A person is involved in a visible
 * event when:
 * - the event has people: the person is one of them, takes them or picks them
 *   up (`memberIds`, `escortMemberId`, `pickupMemberId`);
 * - the event has no people: the person is its author;
 * - the row is the masked «Occupato» of someone else: the person is its
 *   author, the only thing the row says.
 * Whoever wrote an event without being in it does not count. «Da decidere»
 * lets nobody in. Pure: no reading and no clock. It is not `isInvolved` of
 * `src/lib/calendar.ts`, which belongs to the lens of Oggi.
 */
export function involves(event: HouseholdEvent, memberId: string): boolean {
  if (event.masked) return event.authorMemberId === memberId;
  if (event.memberIds.includes(memberId)) return true;
  if (event.escortMemberId === memberId) return true;
  if (event.pickupMemberId === memberId) return true;
  return event.memberIds.length === 0 && event.authorMemberId === memberId;
}

/** True if at least one of the people is involved. */
export function involvesAny(
  event: HouseholdEvent,
  memberIds: readonly string[],
): boolean {
  return memberIds.some((memberId) => involves(event, memberId));
}

/**
 * The people of a filter that are involved in an event, in the order of the
 * filter. Used to put them first in the dots of a row.
 */
export function involvedAmong(
  event: HouseholdEvent,
  memberIds: readonly string[],
): string[] {
  return memberIds.filter((memberId) => involves(event, memberId));
}
