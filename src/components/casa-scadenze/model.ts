import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import { daysUntilDay, type Instant } from "@/lib/datetime";
import {
  rowRepeatText,
  rowWhenText,
  type DeadlineRecurrence,
} from "@/lib/deadline-recurrence";

/** A deadline as the list shows it: nothing the list does not draw. */
export type Deadline = {
  id: string;
  title: string;
  /** `YYYY-MM-DD` calendar day, no time */
  dueDate: string;
  forMemberId: string | null;
  isPrivate: boolean;
  recurrence: DeadlineRecurrence;
  intervalDays: number | null;
  createdAt: string;
};

export type DeadlineMember = {
  id: string;
  name: string;
  color: MemberColor;
  /** Two letters when someone shares the first one (`memberInitials`) */
  initials: string;
};

/** «Scadute», «Entro un mese» (0 to 30 days), «Più avanti». */
export type DeadlineGroupKey = "overdue" | "soon" | "later";

export const DEADLINE_GROUPS: ReadonlyArray<DeadlineGroupKey> = [
  "overdue",
  "soon",
  "later",
];

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Due date, then oldest created, then id. */
export function byDueDate(a: Deadline, b: Deadline): number {
  return (
    compareStrings(a.dueDate, b.dueDate) ||
    compareStrings(a.createdAt, b.createdAt) ||
    compareStrings(a.id, b.id)
  );
}

export type DeadlineView = {
  deadline: Deadline;
  group: DeadlineGroupKey;
  /** «Domani», «Tra 6 giorni», «10 dicembre» */
  whenText: string;
  /** «ogni anno», or null when it does not repeat */
  repeatText: string | null;
  /** Who or what it is about, when said and still there */
  about: DeadlineMember | null;
};

export function toView(
  deadline: Deadline,
  membersById: ReadonlyMap<string, DeadlineMember>,
  now: Instant,
): DeadlineView {
  const days = daysUntilDay(deadline.dueDate, now);
  return {
    deadline,
    group: days < 0 ? "overdue" : days <= 30 ? "soon" : "later",
    whenText: rowWhenText(deadline.dueDate, now),
    repeatText: rowRepeatText(deadline.recurrence, deadline.intervalDays),
    about: deadline.forMemberId
      ? (membersById.get(deadline.forMemberId) ?? null)
      : null,
  };
}
