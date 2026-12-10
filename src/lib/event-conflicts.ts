import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * The occurrences that overlap an interval for some people
 * (`find_event_conflicts`, DB-1 #510): what the sheet «Nuovo impegno» asks
 * before saving (`mn1-21`).
 *
 * An event the reader does not see in full comes back masked («Occupato»): the
 * type has two variants, so a page cannot read a title, a place or the people
 * of a masked row. The title of a masked row is never read from the answer.
 */

type Row =
  Database["public"]["Functions"]["find_event_conflicts"]["Returns"][number];

export type EventConflict =
  | {
      masked: false;
      /** The person of the form who is busy */
      memberId: string;
      eventId: string;
      /** `YYYY-MM-DD` (Rome) of the occurrence */
      occurrenceDate: string;
      startsAt: string;
      endsAt: string;
      title: string;
      authorMemberId: string | null;
      memberIds: string[];
      escortMemberId: string | null;
      pickupMemberId: string | null;
    }
  | {
      masked: true;
      memberId: string;
      startsAt: string;
      endsAt: string;
      /** Only the author's dot is shown on a masked row */
      authorMemberId: string | null;
    };

export type FindConflictsInput = {
  startsAt: Date;
  endsAt: Date;
  memberIds: readonly string[];
  escortId?: string | null;
  pickupId?: string | null;
  /** The event being changed: none of its occurrences counts */
  excludeEventId?: string | null;
};

/** `{ ok: false }` is any failure: the caller saves without the check. */
export type FindConflictsResult =
  { ok: true; conflicts: EventConflict[] } | { ok: false };

type RawRow = Omit<
  Row,
  | "author_member_id"
  | "escort_member_id"
  | "pickup_member_id"
  | "member_ids"
  | "occurrence_date"
> & {
  author_member_id: string | null;
  escort_member_id: string | null;
  pickup_member_id: string | null;
  member_ids: string[] | null;
  occurrence_date: string | null;
};

/** One row of the answer, or null if it is not shaped as expected. Pure. */
export function toConflict(raw: RawRow): EventConflict | null {
  if (
    typeof raw.member_id !== "string" ||
    typeof raw.starts_at !== "string" ||
    typeof raw.ends_at !== "string"
  ) {
    return null;
  }
  if (raw.is_masked === true) {
    return {
      masked: true,
      memberId: raw.member_id,
      startsAt: raw.starts_at,
      endsAt: raw.ends_at,
      authorMemberId: raw.author_member_id,
    };
  }
  if (
    typeof raw.event_id !== "string" ||
    typeof raw.title !== "string" ||
    typeof raw.occurrence_date !== "string"
  ) {
    return null;
  }
  return {
    masked: false,
    memberId: raw.member_id,
    eventId: raw.event_id,
    occurrenceDate: raw.occurrence_date,
    startsAt: raw.starts_at,
    endsAt: raw.ends_at,
    title: raw.title,
    authorMemberId: raw.author_member_id,
    memberIds: raw.member_ids ?? [],
    escortMemberId: raw.escort_member_id,
    pickupMemberId: raw.pickup_member_id,
  };
}

/**
 * Asks the database for the overlaps of one occurrence. Never throws. A
 * failure of any kind is `{ ok: false }`: the sheet then saves at once (the
 * check is a courtesy, never a gate).
 */
export async function findEventConflicts(
  supabase: SupabaseClient<Database>,
  input: FindConflictsInput,
): Promise<FindConflictsResult> {
  try {
    const { data, error } = await supabase.rpc("find_event_conflicts", {
      p_starts_at: input.startsAt.toISOString(),
      p_ends_at: input.endsAt.toISOString(),
      p_member_ids: [...input.memberIds],
      ...(input.escortId ? { p_escort_member_id: input.escortId } : {}),
      ...(input.pickupId ? { p_pickup_member_id: input.pickupId } : {}),
      ...(input.excludeEventId
        ? { p_exclude_event_id: input.excludeEventId }
        : {}),
    });
    if (error || !Array.isArray(data)) return { ok: false };
    const conflicts: EventConflict[] = [];
    for (const row of data as unknown as RawRow[]) {
      const conflict = toConflict(row);
      if (!conflict) return { ok: false };
      conflicts.push(conflict);
    }
    return { ok: true, conflicts };
  } catch {
    return { ok: false };
  }
}
