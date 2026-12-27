import type { Database } from "@/types/database";
import type { ChoosableColor } from "@/components/ui/ColorChoice/ColorChoice";
import { createClient } from "@/lib/supabase/client";

/** What the sheet sends: the full new state of the profile of one child. */
export type ChildProfileValues = {
  name: string;
  birthDate: string | null;
  color: ChoosableColor;
  schoolName: string | null;
  schoolClass: string | null;
  /** `HH:MM` */
  startsAt: string | null;
  /** `HH:MM` */
  endsAt: string | null;
  /** ISO weekdays, only with a timetable */
  days: number[];
  /** Sent back as it was: the page neither shows nor edits it */
  schoolNote: string | null;
  shoeSize: string | null;
  clothingSize: string | null;
  /** Sent back as it was: the page neither shows nor edits it */
  pajamaSize: string | null;
  notes: string | null;
  teachers: ReadonlyArray<{
    /** `null` for a new teacher */
    id: string | null;
    name: string;
    subject: string | null;
    /** Sent back as it was: the sheet neither shows nor edits it */
    phone: string | null;
  }>;
};

export type SaveResult =
  | { ok: true }
  | {
      ok: false;
      /** `color-taken`: 23505. `date`: 23514. `network`: no answer arrived. `server`: anything else. */
      reason: "color-taken" | "date" | "network" | "server";
    };

type Args = Database["public"]["Functions"]["save_child_profile"]["Args"];

/**
 * Saves everything in one call of `save_child_profile` (all or nothing). The
 * browser sends only the id of the child and the values: the Nest is decided
 * by the database from the session. Texts, names and dates travel in the body,
 * never in the address; the error is read only for its code and status, never
 * shown or logged.
 */
export async function saveChildProfile(
  childId: string,
  values: ChildProfileValues,
): Promise<SaveResult> {
  const { startsAt, endsAt } = values;
  const hasTimetable = startsAt !== null && endsAt !== null;
  const args: Args = {
    p_member_id: childId,
    p_name: values.name,
    p_color: values.color,
    p_teachers: values.teachers.map((teacher) => ({
      ...(teacher.id ? { id: teacher.id } : {}),
      name: teacher.name,
      subject: teacher.subject,
      phone: teacher.phone,
    })),
    ...(values.birthDate ? { p_birth_date: values.birthDate } : {}),
    ...(values.schoolName ? { p_school_name: values.schoolName } : {}),
    ...(values.schoolClass ? { p_school_class: values.schoolClass } : {}),
    ...(startsAt !== null && endsAt !== null
      ? {
          p_school_starts_at: startsAt,
          p_school_ends_at: endsAt,
          p_school_days: values.days,
        }
      : {}),
    ...(hasTimetable && values.schoolNote
      ? { p_school_note: values.schoolNote }
      : {}),
    ...(values.shoeSize ? { p_shoe_size: values.shoeSize } : {}),
    ...(values.clothingSize ? { p_clothing_size: values.clothingSize } : {}),
    ...(values.pajamaSize ? { p_pajama_size: values.pajamaSize } : {}),
    ...(values.notes ? { p_notes: values.notes } : {}),
  };
  try {
    const supabase = createClient();
    const { error, status } = await supabase.rpc("save_child_profile", args);
    if (!error) return { ok: true };
    if (error.code === "23505") return { ok: false, reason: "color-taken" };
    if (error.code === "23514") return { ok: false, reason: "date" };
    return { ok: false, reason: status === 0 ? "network" : "server" };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type RemoveResult =
  { ok: true } | { ok: false; reason: "network" | "server" };

/**
 * Takes the child out of the Nest: a `delete` on `household_members` (the
 * policy lets only who organises do it; what hangs on the child goes with it,
 * decided by the database). Nothing is read back.
 */
export async function removeChild(childId: string): Promise<RemoveResult> {
  try {
    const supabase = createClient();
    const { error, status } = await supabase
      .from("household_members")
      .delete()
      .eq("id", childId);
    if (!error) return { ok: true };
    return { ok: false, reason: status === 0 ? "network" : "server" };
  } catch {
    return { ok: false, reason: "network" };
  }
}
