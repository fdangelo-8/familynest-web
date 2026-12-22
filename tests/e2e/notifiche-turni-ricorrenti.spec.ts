import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  listNotifications,
  recurringTodoClock,
  type RecurringTodoTurnNotification,
} from "../../src/lib/notifications";
import type { Database } from "../../src/types/database";

// Turns of the things of every day in `notifications.ts` (#972, for A10 #543):
// no browser, no database. The day of a turn is the `occurrence_date` the
// database wrote (a date of Rome): nothing here computes an instant from it,
// so summer time, the end of the month and the zone of the machine change
// nothing.

type Client = SupabaseClient<Database>;

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

type Check = { todo_id: string; done_on: string };

/**
 * A client for `listNotifications` with only turns: the table of the
 * notifications and the table of the checks, with the filters it was asked for.
 */
function turnsClient(
  rows: unknown[],
  checks: Check[] | { error: { code: string }; status: number } = [],
  members: { todo_id: string; weekday: number | null }[] = [],
) {
  const asked: { table: string; filters: unknown[][] }[] = [];
  const client = {
    from: (table: string) => {
      const filters: unknown[][] = [];
      asked.push({ table, filters });
      const chain: Record<string, unknown> = {};
      const done = () => {
        if (table === "notifications") {
          return { data: rows, error: null, status: 200 };
        }
        if (table === "recurring_todo_members") {
          return { data: members, error: null, status: 200 };
        }
        return Array.isArray(checks)
          ? { data: checks, error: null, status: 200 }
          : { data: null, error: checks.error, status: checks.status };
      };
      for (const method of ["select", "gte", "order", "in", "limit"]) {
        chain[method] = (...args: unknown[]) => {
          filters.push([method, ...args]);
          // The list ends with `limit`, the checks with their second `in`,
          // the people with their only `in`.
          const ins = filters.filter(([name]) => name === "in").length;
          const last =
            table === "notifications"
              ? method === "limit"
              : method === "in" &&
                ins === (table === "recurring_todo_members" ? 1 : 2);
          return last ? Promise.resolve(done()) : chain;
        };
      }
      return chain;
    },
  } as unknown as Client;
  return { client, asked };
}

const base = {
  event_id: null,
  occurrence_date: null,
  days_before: null,
  evening_date: null,
  free_from: null,
  item_count: null,
  actor: null,
  todo: null,
  deadline: null,
  recurring_todo: null,
  read_at: null,
  kind: "recurring_todo_turn",
};

function turn(
  n: number,
  day: string | null,
  todo: Record<string, unknown> | null,
  createdAt = "2026-11-05T08:00:00Z",
) {
  return {
    ...base,
    id: ID(n),
    created_at: createdAt,
    occurrence_date: day,
    recurring_todo_id: todo ? (todo.id as string) : null,
    recurring_todo: todo,
  };
}

const thing = (n: number, extra: Record<string, unknown> = {}) => ({
  id: ID(n),
  title: `Cosa ${n}`,
  time_slot: "evening",
  at_time: null,
  rotation: "rotation",
  for_member: null,
  ...extra,
});

async function turns(client: Client): Promise<RecurringTodoTurnNotification[]> {
  const result = await listNotifications(
    client,
    new Date("2026-11-05T10:00:00Z"),
  );
  expect(result.ok).toBe(true);
  if (!result.ok) return [];
  return result.notifications.filter(
    (item): item is RecurringTodoTurnNotification =>
      item.kind === "recurring_todo_turn",
  );
}

test.describe("turni di una cosa di ogni giorno (#972)", () => {
  test("l'ora del turno: Mattina, Sera, «Alle» senza secondi, o nessuna", () => {
    expect(recurringTodoClock("morning", null)).toBe("08:00");
    expect(recurringTodoClock("evening", null)).toBe("19:00");
    // The slots ignore any time stored with them.
    expect(recurringTodoClock("morning", "21:00:00")).toBe("08:00");
    expect(recurringTodoClock("at", "21:00:00")).toBe("21:00");
    expect(recurringTodoClock("at", "07:05")).toBe("07:05");
    expect(recurringTodoClock("at", "00:00:00")).toBe("00:00");
    expect(recurringTodoClock("at", "23:59:59.5")).toBe("23:59");
    expect(recurringTodoClock("anytime", null)).toBeNull();
    expect(recurringTodoClock("anytime", "10:00:00")).toBeNull();
    expect(recurringTodoClock("at", null)).toBeNull();
    // Not a time: no time, never a wrong one.
    for (const bad of ["24:00:00", "12:60:00", "9:00", "", "sera", "21"]) {
      expect(recurringTodoClock("at", bad)).toBeNull();
    }
    expect(recurringTodoClock("night", "21:00:00")).toBeNull();
  });

  test("righe lette: titolo, ora, «chi è libero» o «tocca a te», per chi è", async () => {
    const forMember = { id: ID(10), name: "Biscotto", color: "lampone" };
    const { client } = turnsClient([
      turn(
        1,
        "2026-11-05",
        thing(20, { rotation: "anyone", time_slot: "at", at_time: "21:00:00" }),
      ),
      turn(
        2,
        "2026-11-05",
        thing(21, { time_slot: "anytime", for_member: forMember }),
      ),
    ]);
    const [free, mine] = await turns(client);
    expect(free).toMatchObject({
      kind: "recurring_todo_turn",
      day: "2026-11-05",
      isDone: false,
      todo: { id: ID(20), time: "21:00", anyone: true, forMember: null },
    });
    expect(mine).toMatchObject({
      todo: {
        title: "Cosa 21",
        time: null,
        anyone: false,
        forMember: { memberId: ID(10), name: "Biscotto", color: "lampone" },
      },
    });
  });

  test("giorni limite: cambio d'ora, fine del mese e dell'anno restano il giorno scritto", async () => {
    // 2026-03-29 and 2026-10-25: the days Italy changes the clock; 02:30 does
    // not exist on the first and happens twice on the second.
    const days = [
      "2026-03-29",
      "2026-10-25",
      "2026-02-28",
      "2028-02-29",
      "2026-12-31",
      "2027-01-01",
    ];
    const { client } = turnsClient(
      days.map((day, index) =>
        turn(
          index + 1,
          day,
          thing(30 + index, { time_slot: "at", at_time: "02:30:00" }),
        ),
      ),
    );
    const found = await turns(client);
    expect(found.map((item) => item.day)).toEqual(days);
    expect(found.every((item) => item.todo.time === "02:30")).toBe(true);
  });

  test("fuso: il giorno è quello della data scritta, non quello dell'istante di nascita", async () => {
    // 23:30 UTC of the 31st is already January the 1st in Rome (and 22:30 UTC
    // of June the 30th is already July the 1st): the day written stays.
    const { client } = turnsClient([
      turn(1, "2026-12-31", thing(40), "2026-12-31T23:30:00Z"),
      turn(2, "2026-07-01", thing(41), "2026-06-30T22:30:00Z"),
    ]);
    const result = await listNotifications(
      client,
      new Date("2027-01-01T10:00:00Z"),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.notifications.map((item) =>
        item.kind === "recurring_todo_turn" ? item.day : null,
      ),
    ).toEqual(["2026-12-31", "2026-07-01"]);
  });

  test("fatta oggi: la spunta di quella cosa in quel giorno, non di un altro giorno né di un'altra cosa", async () => {
    const { client, asked } = turnsClient(
      [
        turn(1, "2026-11-05", thing(50)),
        turn(2, "2026-11-04", thing(50), "2026-11-04T17:00:00Z"),
        turn(3, "2026-11-05", thing(51)),
      ],
      [
        { todo_id: ID(50), done_on: "2026-11-05" },
        // Another thing on another day: counts for no row.
        { todo_id: ID(51), done_on: "2026-11-04" },
      ],
    );
    const found = await turns(client);
    expect(found.map((item) => item.isDone)).toEqual([true, false, false]);
    // One read for all the turns, only ids and days travel.
    const reads = asked.filter(
      (call) => call.table === "recurring_todo_checks",
    );
    expect(reads).toHaveLength(1);
    expect(reads[0]?.filters).toContainEqual([
      "in",
      "todo_id",
      [ID(50), ID(51)],
    ]);
    expect(reads[0]?.filters).toContainEqual([
      "in",
      "done_on",
      ["2026-11-05", "2026-11-04"],
    ]);
  });

  test("«Per giorno della settimana»: senza nessuno quel giorno è «chi è libero», con una persona no", async () => {
    // 2026-11-05 is a Thursday (4), 2026-11-06 a Friday (5), 2026-11-08 a Sunday (7).
    const weekday = thing(80, { rotation: "weekday" });
    const { client, asked } = turnsClient(
      [
        turn(1, "2026-11-05", weekday),
        turn(2, "2026-11-06", weekday),
        turn(3, "2026-11-08", weekday),
        turn(4, "2026-11-05", thing(81)),
        turn(5, "2026-11-05", thing(82, { rotation: "weekday" })),
      ],
      [],
      [
        { todo_id: ID(80), weekday: 4 },
        { todo_id: ID(80), weekday: 7 },
        // Another thing has Thursday: it says nothing about this one.
        { todo_id: ID(82), weekday: 1 },
        { todo_id: ID(80), weekday: null },
      ],
    );
    const found = await turns(client);
    expect(found.map((item) => item.todo.anyone)).toEqual([
      false,
      true,
      false,
      false,
      true,
    ]);
    // Only the weekday things are asked for people.
    const people = asked.filter(
      (call) => call.table === "recurring_todo_members",
    );
    expect(people).toHaveLength(1);
    expect(people[0]?.filters).toContainEqual([
      "in",
      "todo_id",
      [ID(80), ID(82)],
    ]);
  });

  test("senza turni non legge le spunte; una cosa sparita o un giorno rovinato non si mostra", async () => {
    const none = turnsClient([
      {
        ...base,
        id: ID(1),
        kind: "member_joined",
        created_at: "2026-11-05T08:00:00Z",
        actor: { id: ID(10), name: "Laura", color: "lampone" },
      },
    ]);
    await listNotifications(none.client);
    expect(none.asked.map((call) => call.table)).toEqual(["notifications"]);

    const { client } = turnsClient([
      turn(1, "2026-11-05", null),
      turn(2, null, thing(60)),
      turn(3, "2026-02-30x", thing(61)),
      turn(4, "5/11/2026", thing(62)),
      turn(5, "2026-11-05", thing(63)),
    ]);
    const found = await turns(client);
    expect(found.map((item) => item.todo.id)).toEqual([ID(63)]);
  });

  test("se la lettura delle spunte fallisce, fallisce tutto l'elenco, con il motivo dello status", async () => {
    const rows = [turn(1, "2026-11-05", thing(70))];
    const server = turnsClient(rows, { error: { code: "XX000" }, status: 500 });
    expect(await listNotifications(server.client)).toEqual({
      ok: false,
      reason: "server",
    });
    // Status 0 is the network, whatever the code says.
    const network = turnsClient(rows, { error: { code: "500" }, status: 0 });
    expect(await listNotifications(network.client)).toEqual({
      ok: false,
      reason: "network",
    });
    const throwing = {
      from: (table: string) => {
        if (table === "notifications") {
          return turnsClient(rows).client.from("notifications");
        }
        throw new Error("offline");
      },
    } as unknown as Client;
    expect(await listNotifications(throwing)).toEqual({
      ok: false,
      reason: "network",
    });
  });
});
