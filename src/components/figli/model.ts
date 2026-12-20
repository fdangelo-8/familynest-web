import type { MemberColor } from "@/components/ui/Avatar/Avatar";
import type { TakenColor } from "@/components/ui/ColorChoice/ColorChoice";
import {
  formatAge,
  formatMonthYear,
  formatSchoolDays,
  formatTime,
  fromFieldValues,
  dayAndMonth,
  toDayKey,
} from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";

/*
 * What the page of a child reads and how it turns into text (A14, #547). Pure
 * functions: «now» is always an argument (the page takes it in the browser).
 */

/** Most teachers of a child, as in the database. */
export const MAX_TEACHERS = 5;

export type Teacher = {
  id: string;
  name: string;
  subject: string | null;
  /** Never shown: it only travels back to the database when saving */
  phone: string | null;
};

export type ChildProfileRow = {
  schoolName: string | null;
  schoolClass: string | null;
  /** `HH:MM` */
  startsAt: string | null;
  /** `HH:MM` */
  endsAt: string | null;
  days: number[];
  /** Not shown and not edited here: sent back unchanged when saving */
  schoolNote: string | null;
  shoeSize: string | null;
  clothingSize: string | null;
  /** Not shown and not edited here: sent back unchanged when saving */
  pajamaSize: string | null;
  notes: string | null;
  sizesUpdatedAt: string | null;
  /** The member who changed the sizes last, when still in the Nest */
  sizesUpdatedBy: { name: string; isReader: boolean } | null;
};

export type ChildData = {
  child: {
    id: string;
    name: string;
    color: MemberColor;
    /** `YYYY-MM-DD` */
    birthDate: string | null;
  };
  /** Colours of the other members of the Nest */
  taken: TakenColor[];
  profile: ChildProfileRow;
  teachers: Teacher[];
  /** The reader organises the Nest: «Togli … dal Nest» */
  canRemove: boolean;
  /** The instant of the reading: «now» for every calculation */
  readAt: Date;
};

export const nonEmpty = (value: string | null | undefined): value is string =>
  typeof value === "string" && value.trim() !== "";

/** `08:15:00` (database) or `08:15` to `08:15`. */
export function toTimeValue(time: string | null): string | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return null;
  return `${(match[1] ?? "").padStart(2, "0")}:${match[2]}`;
}

/** `08:15` to `8:15`, with the same function as the events. */
export function formatSchoolTime(time: string): string {
  // A day without clock changes: the hour is the one written.
  return formatTime(fromFieldValues("2026-01-15", time));
}

/** «9 anni · compie gli anni il 14 maggio»; `null` without a birth date. */
export function headSubtitle(
  birthDate: string | null,
  now: Date,
): string | null {
  if (!birthDate) return null;
  return t(it.subtitle, {
    age: formatAge(birthDate, now),
    // The same date as «now»: the year is left out.
    day: dayAndMonth(birthDate, birthDate),
  });
}

/** «A (x), B e C»: the order saved, no phone. `null` without teachers. */
export function teachersText(teachers: ReadonlyArray<Teacher>): string | null {
  const names = teachers
    .filter((teacher) => nonEmpty(teacher.name))
    .map((teacher) =>
      nonEmpty(teacher.subject)
        ? t(it.teacherWithSubject, {
            name: teacher.name,
            subject: teacher.subject,
          })
        : teacher.name,
    );
  const last = names[names.length - 1];
  if (last === undefined) return null;
  if (names.length === 1) return last;
  return t(it.teachersMany, { list: names.slice(0, -1).join(", "), last });
}

/** «8:30–16:30, dal lunedì al venerdì»; `null` without a timetable. */
export function timetableText(profile: ChildProfileRow): string | null {
  if (!profile.startsAt || !profile.endsAt) return null;
  const days = formatSchoolDays(profile.days);
  const start = formatSchoolTime(profile.startsAt);
  const end = formatSchoolTime(profile.endsAt);
  if (!days) return `${start}–${end}`;
  return t(it.timetable, {
    start,
    end,
    days: days.charAt(0).toLocaleLowerCase("it-IT") + days.slice(1),
  });
}

export type Row = { label: string; value: string };

/** The rows of «Scuola»: only the ones with a value. */
export function schoolRows(
  profile: ChildProfileRow,
  teachers: ReadonlyArray<Teacher>,
): Row[] {
  const rows: Array<Row | null> = [
    nonEmpty(profile.schoolName)
      ? { label: it.rows.school, value: profile.schoolName }
      : null,
    nonEmpty(profile.schoolClass)
      ? { label: it.rows.classroom, value: profile.schoolClass }
      : null,
    teachersText(teachers)
      ? { label: it.rows.teachers, value: teachersText(teachers) ?? "" }
      : null,
    timetableText(profile)
      ? { label: it.rows.timetable, value: timetableText(profile) ?? "" }
      : null,
  ];
  return rows.filter((row): row is Row => row !== null);
}

/** The rows of «Taglie»: only the ones with a value. */
export function sizeRows(profile: ChildProfileRow): Row[] {
  const rows: Array<Row | null> = [
    nonEmpty(profile.clothingSize)
      ? { label: it.rows.clothes, value: profile.clothingSize }
      : null,
    nonEmpty(profile.shoeSize)
      ? { label: it.rows.shoes, value: profile.shoeSize }
      : null,
  ];
  return rows.filter((row): row is Row => row !== null);
}

/**
 * «Aggiornate a settembre da Laura.»: the year only when it is not this one,
 * «da te» for the reader, no «da …» without a known author. `null` when the
 * sizes have no date.
 */
export function sizesUpdatedText(
  profile: ChildProfileRow,
  now: Date,
): string | null {
  if (!profile.sizesUpdatedAt) return null;
  const [month, year] = formatMonthYear(profile.sizesUpdatedAt).split(" ");
  if (!month) return null;
  const sameYear = !year || year === toDayKey(now).slice(0, 4);
  const params = {
    month: month.toLocaleLowerCase("it-IT"),
    year: sameYear ? "" : ` ${year}`,
  };
  const by = profile.sizesUpdatedBy;
  if (!by) return t(it.sizesUpdatedNoAuthor, params);
  return t(it.sizesUpdated, {
    ...params,
    author: by.isReader ? it.you : by.name,
  });
}

/** The notes, or `null` when there are none. */
export function notesText(profile: ChildProfileRow): string | null {
  return nonEmpty(profile.notes) ? profile.notes : null;
}

/** True when the child has no school, teacher, size or note to show. */
export function isProfileEmpty(
  profile: ChildProfileRow,
  teachers: ReadonlyArray<Teacher>,
): boolean {
  return (
    schoolRows(profile, teachers).length === 0 &&
    sizeRows(profile).length === 0 &&
    notesText(profile) === null
  );
}

/** The time of the timetable row of the sheet: `8:30–16:30`. */
export function timetableField(
  startsAt: string,
  endsAt: string,
): string | null {
  if (!startsAt || !endsAt) return null;
  return `${formatSchoolTime(startsAt)}–${formatSchoolTime(endsAt)}`;
}
