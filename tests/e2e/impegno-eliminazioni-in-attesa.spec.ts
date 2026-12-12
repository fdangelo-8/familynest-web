import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  addPendingDeletion,
  cancelPendingDeletion,
  commitPendingDeletion,
  isPendingDeletion,
  type DeletionOutcome,
  type SendDeletion,
} from "../../src/lib/pending-deletions";
import {
  listCalendarEvents,
  listHouseholdEvents,
} from "../../src/lib/household-events";
import { searchHousehold } from "../../src/lib/search-household";
import type { Database } from "../../src/types/database";

// «In attesa» deletions (#793): pure rules, no server needed. The tests share
// the module memory, so they run one after the other and each uses its own
// event id.

test.describe.configure({ mode: "serial" });

const NUOTO = "3f1d2c4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const CALL = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

type FakeWindow = EventTarget & { sent: number };
let notified = 0;
const g = globalThis as unknown as { window?: FakeWindow };

test.beforeAll(() => {
  const fake = new EventTarget() as FakeWindow;
  fake.addEventListener("familynest:events-changed", () => {
    notified += 1;
  });
  g.window = fake;
});

test.afterAll(() => {
  delete g.window;
});

function sender(outcome: DeletionOutcome = "ok") {
  const calls: { keepalive: boolean }[] = [];
  const send: SendDeletion = async (options) => {
    calls.push(options);
    return outcome;
  };
  return { send, calls };
}

test("CA-1: «this» hides only that day and notifies once", () => {
  const { send } = sender();
  const before = notified;
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "this",
    send,
  });
  expect(isPendingDeletion(NUOTO, "2027-01-13")).toBe(true);
  expect(isPendingDeletion(NUOTO, "2027-01-06")).toBe(false);
  expect(isPendingDeletion(NUOTO, "2027-01-20")).toBe(false);
  expect(notified - before).toBe(1);
  cancelPendingDeletion(NUOTO, "2027-01-13");
});

test("CA-2: «following» hides that day and the later ones", () => {
  const { send } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "following",
    send,
  });
  expect(isPendingDeletion(NUOTO, "2027-01-06")).toBe(false);
  expect(isPendingDeletion(NUOTO, "2027-01-13")).toBe(true);
  expect(isPendingDeletion(NUOTO, "2027-01-20")).toBe(true);
  expect(isPendingDeletion(CALL, "2027-01-20")).toBe(false);
  cancelPendingDeletion(NUOTO, "2027-01-13");
});

test("CA-3: cancel sends nothing and notifies again", () => {
  const { send, calls } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "this",
    send,
  });
  const before = notified;
  cancelPendingDeletion(NUOTO, "2027-01-13");
  expect(calls).toHaveLength(0);
  expect(isPendingDeletion(NUOTO, "2027-01-13")).toBe(false);
  expect(notified - before).toBe(1);
});

test("CA-4: committing twice sends once", async () => {
  const { send, calls } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "this",
    send,
  });
  expect(await commitPendingDeletion(NUOTO, "2027-01-13")).toBe("ok");
  await commitPendingDeletion(NUOTO, "2027-01-13");
  expect(calls).toEqual([{ keepalive: false }]);
  expect(isPendingDeletion(NUOTO, "2027-01-13")).toBe(false);
});

test("CA-5: a failed sending shows the event again", async () => {
  const { send } = sender("failed");
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "this",
    send,
  });
  expect(await commitPendingDeletion(NUOTO, "2027-01-13")).toBe("failed");
  expect(isPendingDeletion(NUOTO, "2027-01-13")).toBe(false);
});

test("CA-6: pagehide sends the waiting ones with keepalive", async () => {
  const { send, calls } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "this",
    send,
  });
  g.window?.dispatchEvent(new Event("pagehide"));
  expect(calls).toEqual([{ keepalive: true }]);
  expect(isPendingDeletion(NUOTO, "2027-01-13")).toBe(false);
});

function occurrence(id: string | null, day: string, masked = false) {
  return {
    id,
    starts_at: `${day}T15:00:00+00:00`,
    ends_at: `${day}T16:00:00+00:00`,
    title: id ? "Nuoto" : null,
    location: null,
    visibility: masked ? "busy" : "household",
    is_masked: masked,
    author_member_id: "m1",
    escort_member_id: null,
    member_ids: id ? ["m1"] : null,
  };
}

function fakeClient(rows: unknown[]): SupabaseClient<Database> {
  return {
    rpc: async () => ({ data: rows, error: null }),
  } as unknown as SupabaseClient<Database>;
}

test("CA-7: the readings leave out the waiting occurrence, not the masked rows", async () => {
  const rows = [
    occurrence(NUOTO, "2027-01-06"),
    occurrence(NUOTO, "2027-01-13"),
    occurrence(NUOTO, "2027-01-20"),
    occurrence(null, "2027-01-13", true),
  ];
  const { send } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "this",
    send,
  });
  const from = "2027-01-10T00:00:00Z";
  const to = "2027-01-24T00:00:00Z";
  for (const list of [listHouseholdEvents, listCalendarEvents]) {
    const result = await list(from, to, fakeClient(rows));
    if (!result.ok) throw new Error("reading failed");
    const days = result.events.map((e) =>
      e.masked ? "masked" : e.startsAt.slice(0, 10),
    );
    expect(days).toEqual(["2027-01-06", "2027-01-20", "masked"]);
  }
  cancelPendingDeletion(NUOTO, "2027-01-13");
});

test("CA-8: the search leaves out the waiting occurrence", async () => {
  const hit = (day: string) => ({
    kind: "event",
    id: NUOTO,
    title: "Nuoto",
    location: null,
    starts_at: `${day}T15:00:00+00:00`,
    ends_at: `${day}T16:00:00+00:00`,
    occurrence_day: day,
    visibility: "household",
    is_masked: false,
    author_member_id: "m1",
    member_ids: ["m1"],
    escort_member_id: null,
    recurrence: "weekly",
    recurrence_weekdays: [3],
    series_starts_on: "2027-01-06",
  });
  const { send } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-01-13",
    scope: "this",
    send,
  });
  const result = await searchHousehold(
    { text: "Nuoto" },
    fakeClient([hit("2027-01-13"), hit("2027-01-20")]),
  );
  if (!result.ok) throw new Error("search failed");
  expect(
    result.hits.map((h) => (h.kind === "event" ? h.occurrenceDay : "")),
  ).toEqual(["2027-01-20"]);
  cancelPendingDeletion(NUOTO, "2027-01-13");
});

test("CA-10: on the server nothing is kept and nothing is filtered", async () => {
  const saved = g.window;
  delete g.window;
  try {
    const { send } = sender();
    addPendingDeletion({
      eventId: CALL,
      day: "2027-01-13",
      scope: "this",
      send,
    });
    expect(isPendingDeletion(CALL, "2027-01-13")).toBe(false);
  } finally {
    g.window = saved;
  }
  expect(isPendingDeletion(CALL, "2027-01-13")).toBe(false);
});
