import { expect, test } from "@playwright/test";
import {
  repetitionOf,
  saveEvent,
  visibilityToSave,
} from "@/components/impegni/save";
import { classifySave, initialValues } from "@/components/impegni/model";
import type { EventOccurrence } from "@/lib/household-events";

function occurrence(over: Record<string, unknown>): EventOccurrence {
  return {
    id: "e1",
    title: "Nuoto",
    startsAt: "2030-03-05T16:00:00Z",
    endsAt: "2030-03-05T17:00:00Z",
    occurrenceDate: "2030-03-05",
    recurrence: "weekly",
    recurrenceWeekdays: [2],
    recurrenceUntil: null,
    visibility: "household",
    memberIds: [],
    escortMemberId: null,
    location: null,
    notes: null,
    ...over,
  } as unknown as EventOccurrence;
}

for (const rule of ["daily", "biweekly", "yearly"] as const) {
  test(`un salvataggio senza modifiche lascia la regola ${rule}`, () => {
    const occ = occurrence({
      recurrence: rule,
      recurrenceWeekdays: rule === "biweekly" ? [2] : [],
    });
    const out = repetitionOf(occ, initialValues(occ));
    expect(out.recurrence).toBe(rule);
    expect(out.weekdays).toEqual(rule === "biweekly" ? [2] : null);
  });
}

test("selected non toccato viene rimandato com'è", () => {
  const occ = occurrence({ visibility: "selected" });
  expect(visibilityToSave(occ, initialValues(occ))).toBe("selected");
  expect(
    visibilityToSave(occ, { ...initialValues(occ), visibility: "household" }),
  ).toBe("household");
});

test("saveEvent manda selected e la regola originali", async () => {
  const occ = occurrence({ visibility: "selected", recurrence: "biweekly" });
  let args: Record<string, unknown> = {};
  const supabase = {
    rpc: async (_name: string, a: Record<string, unknown>) => {
      args = a;
      return { data: [{ id: "e1", day: "2030-03-05" }], error: null };
    },
  };
  const out = await saveEvent(
    supabase as never,
    occ,
    initialValues(occ),
    { start: new Date(occ.startsAt), end: new Date(occ.endsAt) },
    "following",
  );
  expect(out.ok).toBe(true);
  expect(args.p_visibility).toBe("selected");
  expect(args.p_recurrence).toBe("biweekly");
});

test("«Solo io» scelto apposta chiude un selected", () => {
  const occ = occurrence({ visibility: "selected" });
  const chosen = { ...initialValues(occ), visibilityChosen: true };
  // Stessa parola di prima ma scelta: si salva quella, non `selected`.
  expect(chosen.visibility).toBe("private");
  expect(visibilityToSave(occ, chosen)).toBe("private");
});

test("classifySave: «Solo io» scelto su un selected è una modifica", () => {
  const occ = occurrence({ visibility: "selected" });
  const initial = initialValues(occ);
  expect(classifySave(occ, initial, initial, []).kind).toBe("none");
  expect(
    classifySave(occ, initial, { ...initial, visibilityChosen: true }, []).kind,
  ).not.toBe("none");
});

test("saveEvent rimanda i flag scolastici con la serie che si ripete", async () => {
  const occ = occurrence({
    untilSchoolEnd: true,
    skipSchoolDaysOff: true,
  });
  let args: Record<string, unknown> = {};
  const supabase = {
    rpc: async (_name: string, a: Record<string, unknown>) => {
      args = a;
      return { data: [{ id: "e1", day: "2030-03-05" }], error: null };
    },
  };
  const times = { start: new Date(occ.startsAt), end: new Date(occ.endsAt) };
  const members = [
    { id: "kid", kind: "child" },
    { id: "mum", kind: "adult" },
  ] as const;
  const withKid = { ...initialValues(occ), memberIds: ["kid", "mum"] };
  await saveEvent(supabase as never, occ, withKid, times, "following", members);
  expect(args.p_until_school_end).toBe(true);
  expect(args.p_skip_school_days_off).toBe(true);

  // Tolti tutti i figli da «Per chi»: il trigger risponderebbe 23514, i flag si spengono.
  await saveEvent(
    supabase as never,
    occ,
    { ...withKid, memberIds: ["mum"] },
    times,
    "following",
    members,
  );
  expect(args.p_until_school_end).toBe(false);
  expect(args.p_skip_school_days_off).toBe(false);

  // Se la serie smette di ripetersi i flag non reggono (23514): si spengono.
  await saveEvent(
    supabase as never,
    occ,
    { ...withKid, repeat: "none" },
    times,
    "following",
    members,
  );
  expect(args.p_until_school_end).toBe(false);
  expect(args.p_skip_school_days_off).toBe(false);
});
