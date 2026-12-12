import {
  formatDayNumber,
  formatTime,
  toDayKey,
  toTimeFieldValue,
  addDaysToDayKey,
  type Instant,
} from "@/lib/datetime";
import {
  formatDayInSentence,
  formatRecurrence,
  joinNames,
} from "@/lib/event-texts";
import type { EventCalendarLink } from "@/lib/household-events";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import type { EventMember, MemberKind } from "@/components/evento-modulo/model";
import { formatDayHeading, recurrenceInfoOf, timeTexts } from "./model";
import type { DetailOccurrence, EventField } from "./occurrence";

/**
 * Pure logic of the detail of A3 (#536): the texts and the rows of the page.
 * Texts of `docs/specifiche/536-impegno.md` §1, all from `it.impegno`. No
 * React, no database.
 */

const m = it.impegno;

type Member = Pick<EventMember, "id" | "name" | "color" | "kind">;

/* ---------- Day and hours ---------- */

/** Last day an all-day event covers (it ends at midnight of the next one). */
function lastDayKey(startsAt: Instant, endsAt: Instant): string {
  const startKey = toDayKey(startsAt);
  const endKey = toDayKey(endsAt);
  if (endKey > startKey && toTimeFieldValue(endsAt) === "00:00") {
    return addDaysToDayKey(endKey, -1);
  }
  return endKey;
}

/**
 * Under the title: «Mercoledì 13 gennaio, dalle 17:00 alle 18:30», «…, tutto il
 * giorno», «Da lunedì 11 gennaio a mercoledì 13 gennaio, tutto il giorno».
 * Ending on another day it is the sentence of `timeTexts`.
 */
export function whenText(occ: DetailOccurrence, now: Instant): string {
  const startKey = toDayKey(occ.startsAt);
  const day = formatDayHeading(startKey, now);
  if (occ.allDay) {
    const lastKey = lastDayKey(occ.startsAt, occ.endsAt);
    if (lastKey <= startKey) return t(m.whenAllDay, { day });
    return t(m.whenAllDayMany, {
      from: formatDayInSentence(startKey, now),
      to: formatDayInSentence(lastKey, now),
    });
  }
  if (toDayKey(occ.endsAt) !== startKey) {
    return `${day}, ${timeTexts(occ.startsAt, occ.endsAt).spoken}`;
  }
  return t(m.whenTimed, {
    day,
    from: formatTime(occ.startsAt),
    to: formatTime(occ.endsAt),
  });
}

/* ---------- People ---------- */

/** Adults only: the ones with an account who can be told. */
const isAdult = (member: Member) => member.kind === "adult";

export function byIds<T extends Pick<Member, "id">>(
  members: ReadonlyArray<T>,
  ids: ReadonlyArray<string | null>,
): T[] {
  const wanted = new Set(ids.filter((id): id is string => id !== null));
  return members.filter((member) => wanted.has(member.id));
}

/** «Per chi»: the names joined with «e», or «Tutti» when everybody is in. */
export function whoText(
  occ: Pick<DetailOccurrence, "memberIds">,
  members: ReadonlyArray<Member>,
): { people: Member[]; text: string } {
  const people = byIds(members, occ.memberIds);
  const everyone = members
    .filter((member) => member.kind !== "pet")
    .every((member) => people.some((p) => p.id === member.id));
  return {
    people,
    text:
      people.length > 1 && everyone
        ? m.everyone
        : joinNames(people.map((p) => p.name)),
  };
}

/** The «Chi porta e chi riprende» section: about a child, or with someone chosen. */
export function showRides(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
  link: EventCalendarLink,
): boolean {
  if (link.isImported) return false;
  const withChild = byIds(members, occ.memberIds).some(
    (member) => member.kind === ("child" satisfies MemberKind),
  );
  return (
    withChild ||
    occ.escortMemberId !== null ||
    occ.pickupMemberId !== null ||
    occ.escortUndecided ||
    occ.pickupUndecided
  );
}

/** Who may change «Lo porta» and «Lo riprende» for the day (DB-1, rule 3). */
export function canChangeRides(
  occ: DetailOccurrence,
  meId: string,
  link: EventCalendarLink,
): boolean {
  if (link.isImported) return false;
  return occ.visibility === "household" || occ.authorMemberId === meId;
}

/** The adults who can be chosen in the sheet of the rides: they see the event in full. */
export function ridePeople(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
): Member[] {
  const ids =
    occ.visibility === "household"
      ? null
      : new Set<string | null>([
          occ.authorMemberId,
          ...occ.memberIds,
          ...(occ.viewerIds ?? []),
          occ.escortMemberId,
          occ.pickupMemberId,
        ]);
  return members.filter(
    (member) => isAdult(member) && (ids === null || ids.has(member.id)),
  );
}

/* ---------- «Chi lo vede» ---------- */

/** The word of «Chi lo vede» for who reads (the author also sees the names). */
export function visibilityText(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
  meId: string,
): string {
  if (occ.visibility === "household") return m.visibilityHousehold;
  if (occ.visibility === "selected") {
    if (occ.authorMemberId === meId && occ.viewerIds) {
      const names = byIds(members, occ.viewerIds).map((p) => p.name);
      if (names.length > 0) {
        return t(m.visibilitySomeNamed, { names: joinNames(names) });
      }
    }
    return m.visibilitySome;
  }
  // `busy` and the old `private`
  return m.visibilityMe;
}

/** Title of a private event for those who cannot see it. */
export function maskedTitle(authorName: string): string {
  return t(m.maskedTitle, { name: authorName });
}

/**
 * Who sees only «occupato», as written under the preview: everybody of the Nest
 * except me and the pets; for «Solo alcune persone» also except the chosen and
 * the involved. Null when the author is not the reader, the event is not
 * private or nobody is left.
 */
export function othersSeeNames(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
  meId: string,
): string[] | null {
  if (occ.authorMemberId !== meId) return null;
  if (occ.visibility !== "busy" && occ.visibility !== "selected") return null;
  const keep =
    occ.visibility === "selected"
      ? new Set<string | null>([
          meId,
          ...(occ.viewerIds ?? []),
          ...occ.memberIds,
          occ.escortMemberId,
          occ.pickupMemberId,
        ])
      : new Set<string | null>([meId]);
  const names = members
    .filter((member) => member.kind !== "pet" && !keep.has(member.id))
    .map((member) => member.name);
  return names.length > 0 ? names : null;
}

export function othersSeeText(names: ReadonlyArray<string>): string {
  return names.length === 1
    ? t(m.othersSeeOne, { name: names[0] as string })
    : t(m.othersSeeMany, { names: joinNames(names) });
}

/* ---------- «Si ripete» and «Avviso» ---------- */

/** «Ogni mercoledì, fino al 9 giugno», «Ogni anno», or null for an event that does not repeat. */
export function repeatText(occ: DetailOccurrence, now: Instant): string | null {
  if (occ.recurrence === "none") return null;
  if (occ.recurrence === "yearly") return m.repeatYearly;
  if (occ.recurrence === "biweekly") return m.repeatBiweekly;
  const rule = formatRecurrence(recurrenceInfoOf(occ), now);
  if (rule === "") return null;
  // A time moved on its own keeps saying so, as before A3.
  return occ.isModified ? `${rule}, questa volta con modifiche` : rule;
}

/** «30 minuti», «Un'ora», «2 ore», «Un giorno»: the choice of the list of the reminders. */
export function reminderChoice(minutes: number): string {
  if (minutes <= 0) return "All'ora dell'impegno";
  if (minutes < 60) return minutes === 1 ? "Un minuto" : `${minutes} minuti`;
  if (minutes < 1440) {
    const hours = minutes / 60;
    if (Number.isInteger(hours)) return hours === 1 ? "Un'ora" : `${hours} ore`;
    return `${minutes} minuti`;
  }
  const days = minutes / 1440;
  if (Number.isInteger(days))
    return days === 1 ? "Un giorno" : `${days} giorni`;
  return `${minutes} minuti`;
}

/**
 * Who gets the reminder: author, the people of the event, who takes and who
 * picks up; only adults, once each, in the order of the members. The reader
 * is «te» and comes last.
 */
export function reminderRecipients(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
  meId: string,
): { names: string[]; me: boolean } {
  const people = byIds(members, [
    occ.authorMemberId,
    ...occ.memberIds,
    occ.escortMemberId,
    occ.pickupMemberId,
  ]).filter(isAdult);
  return {
    names: people.filter((p) => p.id !== meId).map((p) => p.name),
    me: people.some((p) => p.id === meId),
  };
}

/** «30 minuti prima, a Laura e a te»; null without a reminder. */
export function reminderText(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
  meId: string,
): string | null {
  if (occ.reminderMinutesBefore === null) return null;
  const { names, me } = reminderRecipients(occ, members, meId);
  if (names.length === 0 && !me) return null;
  const choice = reminderChoice(occ.reminderMinutesBefore);
  const joined = joinNames(names);
  const base =
    names.length === 0
      ? t(m.reminderMe, { choice })
      : me
        ? t(m.reminderWithMe, { choice, names: joined })
        : t(m.reminderOthers, { choice, names: joined });
  return occ.remindRides ? t(m.reminderRides, { base }) : base;
}

/* ---------- «Da verificare» ---------- */

const FIELD_ORDER: ReadonlyArray<EventField> = [
  "title",
  "day",
  "time",
  "members",
  "location",
];

/** The sentence of the box: «L'ora e «per chi» li abbiamo dedotti dalla tua frase. Vanno bene?». */
export function verifySentence(
  fields: ReadonlyArray<EventField>,
): string | null {
  const ordered = FIELD_ORDER.filter((field) => fields.includes(field));
  if (ordered.length === 0) return null;
  if (ordered.length === 1) {
    const field = ordered[0] as EventField;
    const name = m.verifyField[field];
    return t(field === "time" ? m.verifyOneFeminine : m.verifyOne, {
      field: name,
    });
  }
  const names = ordered.map((field, index) =>
    index === 0 ? m.verifyField[field] : m.verifyFieldNext[field],
  );
  return t(m.verifyMany, { fields: joinNames(names) });
}

/* ---------- Delete ---------- */

/** Everybody concerned but me and the pets, in the order of the members. */
export function deletePeople(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
  meId: string,
): string[] {
  return byIds(members, [
    occ.authorMemberId,
    ...occ.memberIds,
    occ.escortMemberId,
    occ.pickupMemberId,
  ])
    .filter((member) => member.id !== meId && member.kind !== "pet")
    .map((member) => member.name);
}

/** «Si ripete ogni mercoledì. Laura e Sofia non lo vedranno più. Per qualche secondo potrai annullare.» */
export function deleteText(
  occ: DetailOccurrence,
  members: ReadonlyArray<Member>,
  meId: string,
  now: Instant,
): string {
  const parts: string[] = [];
  const rule = formatRecurrence(recurrenceInfoOf(occ), now, {
    capitalized: false,
    withUntil: false,
  });
  if (occ.recurrence !== "none" && rule !== "") {
    parts.push(
      rule === "si ripete" ? "Si ripete." : t(m.deleteRepeats, { rule }),
    );
  }
  const names = deletePeople(occ, members, meId);
  if (names.length === 1) {
    parts.push(t(m.deleteSeesOne, { name: names[0] as string }));
  } else if (names.length > 1) {
    parts.push(t(m.deleteSeesMany, { names: joinNames(names) }));
  } else if (parts.length === 0) {
    parts.push(m.deleteGone);
  }
  parts.push(m.deleteUndo);
  return parts.join(" ");
}

/** «Solo mercoledì 13»: the weekday and the number, lower case. */
export function onlyDayLabel(occ: Pick<DetailOccurrence, "startsAt">): string {
  return t(m.deleteOnlyDay, {
    day: formatDayNumber(occ.startsAt, { capitalized: false }),
  });
}

/** The message after the confirmation, as one line. */
export function deletedText(
  scope: "all" | "one" | "following",
  title: string,
  dayKey: string,
  isFirst: boolean,
  now: Instant,
): string {
  const day = formatDayInSentence(dayKey, now);
  if (scope === "one") return t(m.deletedOne, { day, title });
  if (scope === "following" && !isFirst) {
    return t(m.deletedFrom, { day, title });
  }
  return t(m.deletedAll, { title });
}
