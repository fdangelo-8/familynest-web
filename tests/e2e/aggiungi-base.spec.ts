import { expect, test } from "@playwright/test";
import { createEvent, createEventArgs } from "@/lib/create-event";
import { findEventConflicts, toConflict } from "@/lib/event-conflicts";

// Pezzi condivisi di A2 · Aggiungi (#686): la chiamata di `create_event` con la
// firma completa e la lettura dei sovrapposti. Funzioni senza browser.

const START = new Date("2037-12-01T16:00:00Z");
const END = new Date("2037-12-01T17:00:00Z");

test("create_event: solo i campi obbligatori se il resto manca", () => {
  expect(
    createEventArgs({
      title: "Minibasket",
      startsAt: START,
      endsAt: END,
      visibility: "household",
      memberIds: ["m1"],
    }),
  ).toEqual({
    p_title: "Minibasket",
    p_starts_at: "2037-12-01T16:00:00.000Z",
    p_ends_at: "2037-12-01T17:00:00.000Z",
    p_visibility: "household",
    p_member_ids: ["m1"],
  });
});

test("create_event: tutta la firma, in coda i flag della scuola", () => {
  const args = createEventArgs({
    title: "Scuola",
    startsAt: START,
    endsAt: END,
    visibility: "selected",
    memberIds: ["m1", "m2"],
    location: "Aula",
    escortId: "m1",
    recurrence: "weekly",
    recurrenceWeekdays: [2],
    recurrenceUntil: "2038-06-08",
    notes: "Zaino",
    allDay: true,
    pickupId: "m3",
    escortUndecided: true,
    pickupUndecided: true,
    reminderMinutesBefore: 60,
    remindRides: true,
    unverifiedFields: ["day", "time"],
    viewerIds: ["m3"],
    clientRequestId: "11111111-1111-1111-1111-111111111111",
    placeId: "22222222-2222-2222-2222-222222222222",
    untilSchoolEnd: true,
    skipSchoolDaysOff: true,
  });
  expect(args).toMatchObject({
    p_location: "Aula",
    p_escort_member_id: "m1",
    p_recurrence: "weekly",
    p_recurrence_weekdays: [2],
    p_recurrence_until: "2038-06-08",
    p_notes: "Zaino",
    p_all_day: true,
    p_pickup_member_id: "m3",
    p_escort_undecided: true,
    p_pickup_undecided: true,
    p_reminder_minutes_before: 60,
    p_remind_rides: true,
    p_unverified_fields: ["day", "time"],
    p_viewer_ids: ["m3"],
    p_client_request_id: "11111111-1111-1111-1111-111111111111",
    p_place_id: "22222222-2222-2222-2222-222222222222",
    p_until_school_end: true,
    p_skip_school_days_off: true,
  });
});

test("create_event: l'avviso a zero minuti si manda, «nessun avviso» no", () => {
  const base = {
    title: "T",
    startsAt: START,
    endsAt: END,
    visibility: "busy" as const,
    memberIds: ["m1"],
  };
  expect(createEventArgs({ ...base, reminderMinutesBefore: 0 })).toHaveProperty(
    "p_reminder_minutes_before",
    0,
  );
  expect(
    createEventArgs({ ...base, reminderMinutesBefore: null }),
  ).not.toHaveProperty("p_reminder_minutes_before");
});

test("i flag scolastici non partono se la serie non si ripete", () => {
  const args = createEventArgs({
    title: "T",
    startsAt: START,
    endsAt: END,
    visibility: "busy" as const,
    memberIds: ["m1"],
    untilSchoolEnd: true,
    skipSchoolDaysOff: true,
  });
  expect(args).not.toHaveProperty("p_until_school_end");
  expect(args).not.toHaveProperty("p_skip_school_days_off");
});

const input = {
  title: "T",
  startsAt: START,
  endsAt: END,
  visibility: "busy" as const,
  memberIds: ["m1"],
};

test("create_event: la rete si distingue dallo status, non dal codice", async () => {
  const client = (status: number) =>
    ({
      rpc: async () => ({
        data: null,
        error: { code: "PGRST000", message: "x" },
        status,
      }),
    }) as never;
  expect(await createEvent(client(0), input)).toEqual({
    ok: false,
    reason: "network",
  });
  expect(await createEvent(client(500), input)).toEqual({
    ok: false,
    reason: "server",
  });
  expect(
    await createEvent(
      {
        rpc: async () => {
          throw new Error("down");
        },
      } as never,
      input,
    ),
  ).toEqual({ ok: false, reason: "network" });
});

test("create_event: restituisce l'id", async () => {
  const client = {
    rpc: async () => ({ data: "new-id", error: null, status: 200 }),
  } as never;
  expect(await createEvent(client, input)).toEqual({ ok: true, id: "new-id" });
});

const row = {
  member_id: "m1",
  event_id: "e1",
  occurrence_date: "2037-11-19",
  starts_at: "2037-11-19T16:40:00Z",
  ends_at: "2037-11-19T18:00:00Z",
  is_masked: false,
  title: "Calcio",
  author_member_id: "m2",
  member_ids: ["m2"],
  escort_member_id: "m1",
  pickup_member_id: null,
};

test("sovrapposti: una riga mascherata non porta titolo né persone", () => {
  const masked = toConflict({
    ...row,
    is_masked: true,
    occurrence_date: null,
    title: "segreto",
  });
  expect(masked).toEqual({
    masked: true,
    memberId: "m1",
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    authorMemberId: "m2",
  });
  expect(JSON.stringify(masked)).not.toContain("segreto");
  expect(toConflict(row)).toMatchObject({ masked: false, title: "Calcio" });
});

test("sovrapposti: una risposta storta o un errore non bloccano", async () => {
  const call = (result: unknown) =>
    findEventConflicts({ rpc: async () => result } as never, {
      startsAt: START,
      endsAt: END,
      memberIds: ["m1"],
    });
  expect(await call({ data: [row], error: null })).toMatchObject({
    ok: true,
  });
  expect(await call({ data: [], error: null })).toEqual({
    ok: true,
    conflicts: [],
  });
  expect(await call({ data: null, error: { code: "42501" } })).toEqual({
    ok: false,
  });
  expect(await call({ data: [{ ...row, title: 5 }], error: null })).toEqual({
    ok: false,
  });
});
