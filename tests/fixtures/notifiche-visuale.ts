import { expect, type Page, type Route } from "@playwright/test";

// A fake of the endpoints the Notifiche page (#543) reads and writes in the
// browser, for its visual and accessibility tests: the notifications, the
// reads of the summary (shopping list and things to do done today), the
// occurrence of a changed event and the writes («Fatto», «Segna tutte»,
// «Dopo»). Nothing is written to the database and the shots do not depend on
// what other suites do in the same Nest.
//
// Sign-in, the Nest and its members (Marco, Laura, Sofia, Tommaso, Biscotto)
// are real: the ids of the members are read from the real response and used
// in the fake rows. "Now" is Tuesday 20 October 2026, 15:52 (Rome).

export const NOTIFICHE_NOW = new Date("2026-10-20T15:52:00+02:00");

export type NotificheScenario =
  /** Today: two rows of «Tocca a te» and «Liberi insieme»; yesterday: «In casa» */
  | "normale"
  /** Nothing in the last 30 days */
  | "vuoto"
  /** Birthdays and occasions (#715): two alerts of a child, then three reminders */
  | "compleanni"
  /**
   * The rows of the design (`docs/design/telefono/notifiche/`): four lines of
   * the summary, three of «Tocca a te» (one expired) and three of «In casa»
   * (two unread).
   */
  | "tavola";

export type NotificheFakeOptions = {
  /** What «Dopo» finds: ok, held until release() ("slow"), too late (55000), server error, no network */
  snooze?: "ok" | "slow" | "gone" | "error" | "network";
  scenario?: NotificheScenario;
  /** What the reads of today find: things, nothing, or a failure of the summary */
  summary?: "on" | "off" | "error";
  /** "slow": the list waits until release() is called; "error": it fails */
  list?: "ok" | "slow" | "error";
  /** What the update of «Fatto» finds */
  todo?: "ok" | "already" | "gone" | "error";
  /** The deadline of «normale» repeats: its row has «Fatta» too */
  repeats?: boolean;
};

export type NotificheFake = {
  /** Lets the held list (list: "slow") through */
  release: () => void;
  /** Makes the next marking as read (not the one of the opening) fail */
  failMarking: () => void;
  /** Ids sent to `mark_notifications_read`, one array per call */
  marked: () => string[][];
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS",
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

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

type Member = { id: string; name: string; color: string };

const rome = (value: string) => new Date(`${value}:00+02:00`).toISOString();

export async function installNotificheFake(
  page: Page,
  options: NotificheFakeOptions = {},
): Promise<NotificheFake> {
  const scenario = options.scenario ?? "normale";
  const summaryMode = options.summary ?? "on";
  const listMode = options.list ?? "ok";
  const todoMode = options.todo ?? "ok";
  const snoozeMode = options.snooze ?? "ok";

  let members: Member[] = [];
  let resolveMembers: () => void = () => {};
  const membersReady = new Promise<void>((resolve) => {
    resolveMembers = resolve;
  });
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const marked: string[][] = [];
  let failNext = false;

  const memberOf = (name: string): Member => {
    const found = members.find((m) => m.name === name);
    if (!found) throw new Error(`member ${name} not found in the Nest`);
    return found;
  };
  const idOf = (name: string) =>
    members.find((m) => m.name === name)?.id ?? null;

  // The members of the Nest are real: read the response of the page and
  // remember it (the same query the page makes, with the user column).
  page.on("response", async (response) => {
    const url = decodeURIComponent(response.url());
    if (
      response.request().method() !== "GET" ||
      !url.includes("/rest/v1/household_members?") ||
      !url.includes("select=id,name,color,kind,user_id")
    ) {
      return;
    }
    try {
      members = JSON.parse(
        (await response.body()).toString("utf8"),
      ) as Member[];
    } catch {
      members = [];
    }
    resolveMembers();
  });

  const fail = (route: Route) =>
    json(route, 500, { code: "XX000", message: "fake failure" });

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

  const actor = (name: string) => {
    const member = memberOf(name);
    return { id: member.id, name: member.name, color: member.color };
  };

  const rows = () => {
    if (scenario === "vuoto") return [];
    const blank = {
      event_id: null,
      occurrence_date: null,
      days_before: null,
      evening_date: null,
      free_from: null,
      item_count: null,
      actor: null,
      todo: null,
      deadline: null,
      occasion_id: null,
      birthday_member_id: null,
      occasion_date: null,
      snoozed_at: null,
    };
    if (scenario === "compleanni") {
      return [
        {
          ...blank,
          id: uuid(911),
          kind: "child_birthday_soon",
          created_at: rome("2026-10-20T09:00"),
          read_at: null,
          days_before: 30,
          birthday_member_id: idOf("Sofia"),
          occasion_date: "2026-11-19",
        },
        {
          ...blank,
          id: uuid(912),
          kind: "child_birthday_soon",
          created_at: rome("2026-10-20T08:30"),
          read_at: null,
          days_before: 23,
          birthday_member_id: idOf("Tommaso"),
          occasion_date: "2026-11-12",
          snoozed_at: rome("2026-10-13T10:00"),
        },
        {
          ...blank,
          id: uuid(913),
          kind: "occasion_reminder",
          created_at: rome("2026-10-20T08:00"),
          read_at: null,
          days_before: 0,
          occasion_id: uuid(620),
          occasion_date: "2026-10-20",
        },
        {
          ...blank,
          id: uuid(914),
          kind: "occasion_reminder",
          created_at: rome("2026-10-19T09:00"),
          read_at: rome("2026-10-19T12:00"),
          days_before: 7,
          occasion_id: uuid(610),
          occasion_date: "2026-10-26",
        },
        {
          ...blank,
          id: uuid(915),
          kind: "occasion_reminder",
          created_at: rome("2026-10-19T08:00"),
          read_at: rome("2026-10-19T12:00"),
          days_before: 7,
          birthday_member_id: idOf("Tommaso"),
          occasion_date: "2026-10-26",
        },
      ];
    }
    if (scenario === "tavola") {
      const moved = (n: number, created: string, read: string | null) => ({
        ...blank,
        id: uuid(n),
        kind: "event_time_changed",
        created_at: rome(created),
        read_at: read,
        event_id: uuid(500),
        occurrence_date: "2026-10-22",
        actor: actor("Laura"),
      });
      return [
        {
          ...blank,
          id: uuid(921),
          kind: "recurring_todo_turn",
          created_at: rome("2026-10-20T15:00"),
          read_at: null,
          occurrence_date: "2026-10-20",
          recurring_todo: {
            id: uuid(700),
            title: "Passeggiata della sera di Biscotto",
            time_slot: "at",
            at_time: "21:00:00",
            rotation: "anyone",
            for_member: actor("Biscotto"),
          },
        },
        {
          ...blank,
          id: uuid(922),
          kind: "deadline_reminder",
          created_at: rome("2026-10-12T09:00"),
          read_at: null,
          days_before: 0,
          deadline: {
            id: uuid(400),
            title: "Antiparassitario di Biscotto",
            due_date: "2026-10-12",
            note: null,
            recurrence: "monthly",
            for_member: actor("Biscotto"),
          },
        },
        {
          ...blank,
          id: uuid(923),
          kind: "ride_reminder",
          created_at: rome("2026-10-20T13:00"),
          read_at: null,
          days_before: 0,
          event_id: uuid(501),
          occurrence_date: "2026-10-20",
          ride_leg: "pickup",
        },
        moved(924, "2026-10-20T14:20", null),
        {
          ...blank,
          id: uuid(925),
          kind: "occasion_reminder",
          created_at: rome("2026-10-20T08:00"),
          read_at: null,
          days_before: 7,
          occasion_id: uuid(630),
          occasion_date: "2026-10-27",
        },
        moved(926, "2026-10-19T14:20", null),
        {
          ...blank,
          id: uuid(927),
          kind: "shopping_added",
          created_at: rome("2026-10-19T12:05"),
          read_at: null,
          item_count: 3,
          actor: actor("Laura"),
        },
        {
          ...blank,
          id: uuid(928),
          kind: "shopping_added",
          created_at: rome("2026-10-18T18:40"),
          read_at: rome("2026-10-18T19:00"),
          item_count: 1,
          actor: actor("Laura"),
        },
      ];
    }
    // Newest first, like the database.
    return [
      {
        ...blank,
        id: uuid(901),
        kind: "todo_assigned",
        created_at: rome("2026-10-20T14:20"),
        read_at: null,
        actor: actor("Laura"),
        todo: {
          id: uuid(200),
          title: "Firmare autorizzazione gita",
          due_date: "2026-10-23",
          done_at: null,
        },
      },
      {
        ...blank,
        id: uuid(902),
        kind: "deadline_reminder",
        created_at: rome("2026-10-20T09:00"),
        read_at: null,
        days_before: 7,
        deadline: {
          id: uuid(400),
          title: "Rinnovo carta d'identità di Sofia",
          due_date: "2026-10-27",
          note: "Serve per il nuoto.",
          recurrence: options.repeats ? "monthly" : "none",
          for_member: actor("Sofia"),
        },
      },
      {
        ...blank,
        id: uuid(903),
        kind: "free_together",
        created_at: rome("2026-10-20T08:00"),
        read_at: null,
        evening_date: "2026-10-23",
        free_from: rome("2026-10-23T18:00"),
      },
      {
        ...blank,
        id: uuid(904),
        kind: "shopping_added",
        created_at: rome("2026-10-19T19:05"),
        read_at: null,
        item_count: 3,
        actor: actor("Laura"),
      },
      {
        ...blank,
        id: uuid(905),
        kind: "event_time_changed",
        created_at: rome("2026-10-19T11:40"),
        read_at: rome("2026-10-19T12:00"),
        event_id: uuid(500),
        occurrence_date: "2026-10-22",
        actor: actor("Laura"),
      },
    ];
  };

  await handle("**/rest/v1/notifications*", async (route) => {
    if (listMode === "error") return fail(route);
    if (listMode === "slow") await released;
    await membersReady;
    return json(route, 200, rows());
  });

  // The occasions the birthday and reminder rows are read against.
  await handle("**/rest/v1/rpc/list_occasions*", async (route) => {
    await membersReady;
    const base = {
      occasion_id: null,
      child_member_id: null,
      member_ids: [],
      title: null,
      age: null,
      years: null,
    };
    return json(route, 200, [
      {
        ...base,
        child_member_id: idOf("Sofia"),
        occurs_on: "2026-11-19",
        kind: "birthday",
        title: "Sofia",
        age: 7,
      },
      {
        ...base,
        child_member_id: idOf("Tommaso"),
        occurs_on: "2026-11-12",
        kind: "birthday",
        title: "Tommaso",
        age: 4,
      },
      {
        ...base,
        child_member_id: idOf("Tommaso"),
        occurs_on: "2026-10-26",
        kind: "birthday",
        title: "Tommaso",
        age: 4,
      },
      {
        ...base,
        occasion_id: uuid(620),
        occurs_on: "2026-10-20",
        kind: "other",
        title: "Gita al lago con i nonni",
      },
      {
        ...base,
        occasion_id: uuid(630),
        occurs_on: "2026-10-27",
        kind: "birthday",
        title: "nonna Rita",
      },
      {
        ...base,
        occasion_id: uuid(610),
        occurs_on: "2026-10-26",
        kind: "anniversary",
        member_ids: [idOf("Marco"), idOf("Laura")],
        years: 12,
      },
    ]);
  });

  // «Dopo» (#715): the answers the page tells apart.
  await handle("**/rest/v1/rpc/snooze_child_birthday_alert*", async (route) => {
    if (snoozeMode === "slow") await released;
    if (snoozeMode === "network") return route.abort("failed");
    if (snoozeMode === "gone") {
      return json(route, 400, { code: "55000", message: "too late" });
    }
    if (snoozeMode === "error") return fail(route);
    return route.fulfill({ status: 204, headers: CORS, body: "" });
  });

  await handle("**/rest/v1/rpc/count_unread_notifications*", (route) =>
    json(route, 200, scenario === "vuoto" ? 0 : 3),
  );

  await handle("**/rest/v1/rpc/mark_notifications_read*", (route) => {
    const body = route.request().postDataJSON() as { p_ids?: string[] };
    marked.push(body.p_ids ?? []);
    // The first call is the one of the opening: it always works.
    if (failNext && marked.length > 1) {
      failNext = false;
      return fail(route);
    }
    return route.fulfill({ status: 204, headers: CORS, body: "" });
  });

  // The summary: only how many things were added to the shopping list today.
  await handle("**/rest/v1/shopping_items*", (route) => {
    if (route.request().method() !== "HEAD") return route.fallback();
    if (summaryMode === "error") return fail(route);
    const count = summaryMode === "on" ? 3 : 0;
    return route.fulfill({
      status: 200,
      headers: {
        ...CORS,
        "content-range": count ? `0-${count - 1}/${count}` : "*/0",
      },
      body: "",
    });
  });

  // The things of every day already done: none.
  await handle("**/rest/v1/recurring_todo_checks*", (route) =>
    json(route, 200, []),
  );

  await handle("**/rest/v1/rpc/get_event_occurrence*", async (route) => {
    await membersReady;
    const { p_event_id } = route.request().postDataJSON() as {
      p_event_id?: string;
    };
    // «tavola» has two events: the moved one and the one to pick up from today.
    const pickup = scenario === "tavola" && p_event_id === uuid(501);
    const moved = scenario === "tavola" && !pickup;
    const day = pickup ? "2026-10-20" : "2026-10-22";
    const starts = rome(`${day}T${moved ? "17:00" : "18:00"}`);
    const ends = rome(`${day}T${pickup ? "18:30" : "19:30"}`);
    return json(route, 200, [
      {
        id: pickup ? uuid(501) : uuid(500),
        title: "Nuoto Sofia",
        starts_at: starts,
        ends_at: ends,
        occurrence_date: day,
        series_starts_at: starts,
        series_ends_at: ends,
        location: pickup ? "Piscina comunale" : null,
        notes: null,
        visibility: "household",
        author_member_id: idOf("Laura"),
        escort_member_id: null,
        member_ids: [idOf("Sofia")],
        recurrence: "none",
        recurrence_weekdays: null,
        recurrence_until: null,
        is_modified: false,
      },
    ]);
  });

  await handle("**/rest/v1/todos*", async (route) => {
    const request = route.request();
    const url = decodeURIComponent(request.url());
    if (request.method() === "GET") {
      // The reading after a «Fatto» that changed nothing asks for `done_at`;
      // the summary asks who did the things of today.
      if (url.includes("select=done_at")) {
        if (todoMode === "error") return fail(route);
        return json(
          route,
          200,
          todoMode === "already" ? [{ done_at: rome("2026-10-20T15:40") }] : [],
        );
      }
      if (url.includes("select=done_by_member_id")) {
        if (summaryMode === "error") return fail(route);
        await membersReady;
        const laura = { done_by_member_id: idOf("Laura") };
        return json(route, 200, summaryMode === "on" ? [laura, laura] : []);
      }
      return route.fallback();
    }
    if (request.method() === "PATCH") {
      const body = request.postDataJSON() as { done_at: string | null };
      // «Annulla» (done_at null) always works.
      if (body.done_at !== null) {
        if (todoMode === "error") return fail(route);
        if (todoMode === "already" || todoMode === "gone") {
          return route.fulfill({
            status: 204,
            headers: { ...CORS, "content-range": "*/0" },
            body: "",
          });
        }
      }
      return route.fulfill({
        status: 204,
        headers: { ...CORS, "content-range": "0-0/1" },
        body: "",
      });
    }
    return route.fulfill({ status: 204, headers: CORS, body: "" });
  });

  return {
    release,
    failMarking: () => {
      failNext = true;
    },
    marked: () => marked,
  };
}

/** The rows of a scenario: two of «Tocca a te» and two of «In casa». */
const ROWS = 4;
/** «tavola»: three of «Tocca a te» and three of «In casa». */
const TAVOLA_ROWS = 6;

/**
 * Opens `/notifiche` with the fake and the page clock at the mockup's «now».
 * With `ready` it waits for the page to be read (the rows, or the empty
 * state); the callers of the other states wait for their own sign.
 */
export async function openNotifiche(
  page: Page,
  options: NotificheFakeOptions = {},
  ready = true,
): Promise<NotificheFake> {
  await page.clock.install({ time: NOTIFICHE_NOW });
  const fake = await installNotificheFake(page, options);
  await page.goto("/notifiche");
  if (ready) {
    if (options.scenario === "vuoto") {
      await expect(page.getByText("Niente di nuovo")).toBeVisible({
        timeout: 20_000,
      });
    } else {
      await expect(page.getByTestId("notifica")).toHaveCount(
        options.scenario === "tavola" ? TAVOLA_ROWS : ROWS,
        { timeout: 20_000 },
      );
    }
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  }
  await page.evaluate(() => document.fonts.ready);
  return fake;
}
