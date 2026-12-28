"use client";

import { useCallback, useEffect, useState } from "react";
import { listSchoolDaysOff } from "@/lib/calendar-marks";
import { createClient } from "@/lib/supabase/client";
import { schoolYearOf, type SchoolData } from "./school";

/**
 * The three readings of the «Scuola» band. Only the columns that place it:
 * never the name of the school, the class, the note or the reason of a
 * closure. Null if one of them fails: better no band than a wrong one.
 */
async function readSchool(
  from: string,
  to: string,
): Promise<SchoolData | null> {
  try {
    const client = createClient();
    const [profiles, dayTimes, daysOff] = await Promise.all([
      client
        .from("child_profiles")
        .select("member_id, school_starts_at, school_ends_at, school_days"),
      client
        .from("child_school_day_times")
        .select("member_id, weekday, starts_at, ends_at"),
      listSchoolDaysOff(from, to, client, { withTime: true }),
    ]);
    if (profiles.error || dayTimes.error || !daysOff.ok) return null;
    return {
      profiles: profiles.data.map((row) => ({
        memberId: row.member_id,
        startsAt: row.school_starts_at,
        endsAt: row.school_ends_at,
        days: row.school_days,
      })),
      dayTimes: dayTimes.data.map((row) => ({
        memberId: row.member_id,
        weekday: row.weekday,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      })),
      periods: daysOff.periods,
    };
  } catch {
    return null;
  }
}

/**
 * School data of the school year of `dayKey`. `undefined` until the first
 * answer, `null` if the reading failed (or is not wanted): no band.
 */
export function useSchoolData(
  dayKey: string,
  enabled: boolean,
): { school: SchoolData | null | undefined; reload: () => void } {
  const { from, to } = schoolYearOf(dayKey);
  const [answer, setAnswer] = useState<{
    from: string;
    data: SchoolData | null;
  } | null>(null);
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    void readSchool(from, to).then((data) => {
      if (current) setAnswer({ from, data });
    });
    return () => {
      current = false;
    };
  }, [from, to, enabled, round]);

  useEffect(() => {
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, [reload]);

  if (!enabled) return { school: null, reload };
  return {
    school: answer?.from === from ? answer.data : undefined,
    reload,
  };
}
