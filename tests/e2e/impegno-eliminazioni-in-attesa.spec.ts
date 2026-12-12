import { readFileSync } from "node:fs";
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
const g = globalThis as unknown as {
  window?: FakeWindow;
  document?: EventTarget & { visibilityState: string };
};

test.beforeAll(() => {
  const fake = new EventTarget() as FakeWindow;
  fake.addEventListener("familynest:events-changed", () => {
    notified += 1;
  });
  g.window = fake;
  g.document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
  });
});

test.afterAll(() => {
  delete g.window;
  delete g.document;
});

/** A sending that stays open until the test lets it answer. */
function openSender() {
  const calls: { keepalive: boolean }[] = [];
  let answer: (outcome: DeletionOutcome) => void = () => {};
  const send: SendDeletion = (options) => {
    calls.push(options);
    return new Promise<DeletionOutcome>((resolve) => {
      answer = resolve;
    });
  };
  return { send, calls, answer: (o: DeletionOutcome) => answer(o) };
}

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
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(isPendingDeletion(NUOTO, "2027-01-13")).toBe(false);
});

test("hidden page: sends once with keepalive, a throwing sending does not stop the next ones", async () => {
  const first = {
    eventId: NUOTO,
    day: "2027-02-03",
    scope: "this" as const,
    send: (() => {
      throw new Error("sync failure");
    }) as unknown as SendDeletion,
  };
  const { send, calls } = sender();
  addPendingDeletion(first);
  addPendingDeletion({
    eventId: CALL,
    day: "2027-02-03",
    scope: "this",
    send,
  });
  if (g.document) g.document.visibilityState = "hidden";
  g.document?.dispatchEvent(new Event("visibilitychange"));
  // The same entries are not sent again by the pagehide that follows.
  g.window?.dispatchEvent(new Event("pagehide"));
  g.document?.dispatchEvent(new Event("visibilitychange"));
  if (g.document) g.document.visibilityState = "visible";
  expect(calls).toEqual([{ keepalive: true }]);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(isPendingDeletion(NUOTO, "2027-02-03")).toBe(false);
  expect(isPendingDeletion(CALL, "2027-02-03")).toBe(false);
});

test("sending: stays hidden until the answer, nothing else touches it; two deletions in a row", async () => {
  const one = openSender();
  const two = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-03-03",
    scope: "this",
    send: one.send,
  });
  const committing = commitPendingDeletion(NUOTO, "2027-03-03");
  // The second deletion arrives while the first is on its way.
  addPendingDeletion({
    eventId: CALL,
    day: "2027-03-03",
    scope: "this",
    send: two.send,
  });
  expect(isPendingDeletion(NUOTO, "2027-03-03")).toBe(true);
  expect(isPendingDeletion(CALL, "2027-03-03")).toBe(true);
  // A second confirmation, «Annulla» and the exit do not send nor show again.
  expect(await commitPendingDeletion(NUOTO, "2027-03-03")).toBe("ok");
  cancelPendingDeletion(NUOTO, "2027-03-03");
  g.window?.dispatchEvent(new Event("pagehide"));
  expect(one.calls).toEqual([{ keepalive: false }]);
  expect(isPendingDeletion(NUOTO, "2027-03-03")).toBe(true);
  one.answer("failed");
  expect(await committing).toBe("failed");
  expect(isPendingDeletion(NUOTO, "2027-03-03")).toBe(false);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(two.calls).toEqual([{ keepalive: true }]);
});

test("moved occurrence: the entry day is the start day, not the series day", async () => {
  // The occurrence of Wednesday 13 was moved alone to Thursday 14: it starts
  // on the 14th, while `occurrence_date` (series day) says the 13th.
  const moved = {
    ...occurrence(NUOTO, "2027-04-14"),
    occurrence_date: "2027-04-13",
  };
  const rows = [occurrence(NUOTO, "2027-04-07"), moved];
  const { send } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-04-14",
    scope: "this",
    send,
  });
  const result = await listCalendarEvents(
    "2027-04-05T00:00:00Z",
    "2027-04-19T00:00:00Z",
    fakeClient(rows),
  );
  if (!result.ok) throw new Error("reading failed");
  expect(result.events.map((e) => e.startsAt.slice(0, 10))).toEqual([
    "2027-04-07",
  ]);
  cancelPendingDeletion(NUOTO, "2027-04-14");
});

test("CA-9: nothing is stored, in the page or in the source", async () => {
  const stored: string[] = [];
  const store = {
    setItem: (k: string, v: string) => stored.push(k, v),
    getItem: () => null,
  };
  Object.assign(g, {
    localStorage: store,
    sessionStorage: store,
  });
  const { send } = sender();
  addPendingDeletion({
    eventId: NUOTO,
    day: "2027-05-05",
    scope: "this",
    send,
  });
  await commitPendingDeletion(NUOTO, "2027-05-05");
  delete (g as Record<string, unknown>).localStorage;
  delete (g as Record<string, unknown>).sessionStorage;
  expect(stored).toEqual([]);

  const source = readFileSync("src/lib/pending-deletions.ts", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  for (const word of [
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "document.cookie",
    "history.",
    "location",
    "console.",
  ]) {
    expect(source).not.toContain(word);
  }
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
