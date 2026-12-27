import type { Page, Route } from "@playwright/test";
import { installOggiFake, type OggiFake } from "../fixtures/oggi-visuale";

// Fake data of the boxes of the house of Oggi A1b (#1001, spec #534 §5), for
// the visual tests of the page and of «Personalizza Oggi». It sits on top of
// the fake of Oggi A1a (events, Nest row, invitations): the routes registered
// here come later, so they answer first for things to do, shopping, deadlines
// and the layout. Sign-in, the Nest and its members are real (test user A is
// Marco); nothing is written to the database. Dates are fixed: "now" is Tuesday
// 20 October 2026, 15:52 (Rome).

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-expose-headers": "*",
};

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: CORS,
    body: JSON.stringify(body),
  });
}

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export type TileKey = "day" | "my_things" | "shopping" | "deadlines";
export type LayoutRow = {
  tile: TileKey;
  enabled?: boolean;
  size?: "expanded" | "count_only";
};

/** The order and size of #534 og1-14: Spesa, the things to do, Scadenze. */
export const LAYOUT_DEFAULT: LayoutRow[] = [
  { tile: "day" },
  { tile: "shopping" },
  { tile: "my_things" },
  { tile: "deadlines" },
];

/** The order of og1-15: «Scadenze» only the count. */
export const LAYOUT_PERSONALIZE: LayoutRow[] = [
  { tile: "day" },
  { tile: "my_things" },
  { tile: "shopping" },
  { tile: "deadlines", size: "count_only" },
];

export type HomeOptions = {
  layout?: LayoutRow[];
  /** No things to do, no shopping, no deadlines: the empty boxes */
  empty?: boolean;
  /** The writes of a check never answer: the row stays barred with its message */
  holdChecks?: boolean;
  /** The page never reads the members (Personalizza): do not wait for them */
  withoutMembers?: boolean;
};

const SHOPPING: { name: string; quantity: string | null; who: string[] }[] = [
  { name: "Latte intero", quantity: "2 bottiglie", who: ["Laura"] },
  { name: "Pane integrale", quantity: null, who: ["Marco"] },
  { name: "Uova", quantity: "Una confezione da 6", who: ["Laura"] },
  { name: "Mele", quantity: null, who: [] },
  { name: "Detersivo", quantity: null, who: [] },
  { name: "Caffè", quantity: null, who: [] },
];

export async function installHome(
  page: Page,
  options: HomeOptions = {},
): Promise<OggiFake> {
  const fake = await installOggiFake(page, { scenario: "normale" });

  // The members are real: remember the response of the page.
  let members: { id: string; name: string }[] = [];
  let resolveMembers: () => void = () => {};
  const membersReady = new Promise<void>((resolve) => {
    resolveMembers = resolve;
  });
  // «Personalizza Oggi» reads only counts and never the members: nothing to
  // wait for there.
  if (options.withoutMembers) resolveMembers();
  page.on("response", async (response) => {
    const url = decodeURIComponent(response.url());
    if (
      response.request().method() !== "GET" ||
      !url.includes("/rest/v1/household_members?") ||
      !url.includes("select=id,name,color,kind")
    ) {
      return;
    }
    try {
      members = JSON.parse((await response.body()).toString("utf8"));
    } catch {
      members = [];
    }
    resolveMembers();
  });
  const idOf = (name: string | null) =>
    name ? (members.find((m) => m.name === name)?.id ?? null) : null;

  const handle = (
    pattern: string,
    body: (route: Route) => Promise<unknown> | unknown,
  ) =>
    page.route(pattern, async (route) => {
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers: CORS });
      }
      return body(route);
    });

  const layout = options.layout ?? LAYOUT_DEFAULT;
  await handle("**/rest/v1/rpc/get_today_layout*", (route) =>
    json(
      route,
      200,
      layout.map((row, index) => ({
        tile: row.tile,
        enabled: row.enabled ?? true,
        position: index + 1,
        size: row.size ?? "expanded",
        updated_at: "2026-10-19T09:00:00Z",
      })),
    ),
  );

  const todos = options.empty
    ? []
    : [
        {
          title: "Pagare la mensa",
          assignee: "Laura",
          due: "2026-10-23",
          isPrivate: false,
          by: "Marco",
        },
        {
          title: "Chiamare l'idraulico",
          assignee: "Marco",
          due: "2026-10-23",
          isPrivate: false,
          by: "Marco",
        },
        {
          title: "Comprare il regalo per la maestra",
          assignee: "Marco",
          due: null,
          isPrivate: true,
          by: "Marco",
        },
      ];
  await handle("**/rest/v1/todos*", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      await membersReady;
      return json(
        route,
        200,
        todos.map((todo, index) => ({
          id: uuid(500 + index),
          title: todo.title,
          is_private: todo.isPrivate,
          created_by_member_id: idOf(todo.by),
          assignee_member_id: idOf(todo.assignee),
          due_date: todo.due,
          for_member_id: null,
          created_at: new Date(Date.UTC(2026, 9, 19, 9, index)).toISOString(),
          todo_assignees: [],
        })),
      );
    }
    if (request.method() === "PATCH" && options.holdChecks) {
      return new Promise<void>(() => {});
    }
    return route.fulfill({
      status: 204,
      headers: { ...CORS, "content-range": "0-0/1" },
      body: "",
    });
  });

  await handle("**/rest/v1/shopping_items*", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      await membersReady;
      return json(
        route,
        200,
        (options.empty ? [] : SHOPPING).map((item, index) => ({
          id: uuid(600 + index),
          name: item.name,
          quantity: item.quantity,
          created_at: new Date(Date.UTC(2026, 9, 19, 8, index)).toISOString(),
          shopping_item_assignees: item.who.map((name) => ({
            member_id: idOf(name),
          })),
        })),
      );
    }
    if (request.method() === "PATCH" && options.holdChecks) {
      return new Promise<void>(() => {});
    }
    return route.fulfill({
      status: 204,
      headers: { ...CORS, "content-range": "0-0/1" },
      body: "",
    });
  });

  await handle("**/rest/v1/deadlines*", async (route) => {
    await membersReady;
    const rows = options.empty
      ? []
      : [
          {
            title: "Antiparassitario di Biscotto",
            due: "2026-11-24",
            recurrence: "monthly",
            who: ["Biscotto"],
          },
          {
            title: "Bollo auto",
            due: "2026-11-30",
            recurrence: "yearly",
            who: [] as string[],
          },
        ];
    return json(
      route,
      200,
      rows.map((row, index) => ({
        id: uuid(700 + index),
        title: row.title,
        due_date: row.due,
        is_private: false,
        for_member_id: null,
        recurrence: row.recurrence,
        recurrence_interval_days: null,
        deadline_assignees: row.who.map((name) => ({ member_id: idOf(name) })),
        created_at: new Date(Date.UTC(2026, 9, 1, 9, index)).toISOString(),
      })),
    );
  });

  return fake;
}
