import type { Page, Route } from "@playwright/test";

// A fake of the database functions of the page «Impegno» (A3, #536), for the
// visual and accessibility tests: `get_event_occurrence`,
// `get_event_calendar_link`, `update_event`, `update_event_occurrence`,
// `delete_event_occurrence` and `confirm_event_fields`.
//
// Why: the screenshots need the exact events of the design (Nuoto Sofia, Call
// con Acme) in every state, and the test project is shared with other suites.
// So the browser reads and writes the event through this fake (page.route) and
// nothing is written to the database. Sign-in, the Nest and its members are
// real: the member ids below are the ones of the seed (Casa D'Angelo), and the
// page reads the members from the real endpoint. Test user A is Marco.

export const MEMBER = {
  marco: "a1000000-0000-4000-8000-000000000001",
  laura: "a1000000-0000-4000-8000-000000000002",
  sofia: "a1000000-0000-4000-8000-000000000003",
  tommaso: "a1000000-0000-4000-8000-000000000004",
  biscotto: "a1000000-0000-4000-8000-000000000005",
} as const;

export const EVENT_ID = "e0000000-0000-4000-8000-000000000019";

/** Tuesday 17 November 2026, 10:00 (Europe/Rome): the day before the Nuoto of the design. */
export const NOW = new Date("2026-11-17T10:00:00+01:00");

export const detailUrl = (day = "2026-11-18") =>
  `/impegni/${EVENT_ID}?giorno=${day}`;

type Visibility = "private" | "busy" | "selected" | "household";
type EventField = "title" | "day" | "time" | "members" | "location";

/** One row of `get_event_occurrence`, as the page reads it (DB-1, #510). */
export type FakeRow = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  occurrence_date: string;
  location: string | null;
  notes: string | null;
  visibility: Visibility;
  author_member_id: string | null;
  escort_member_id: string | null;
  pickup_member_id: string | null;
  escort_undecided: boolean;
  pickup_undecided: boolean;
  member_ids: string[];
  recurrence: "none" | "weekly" | "monthly";
  recurrence_weekdays: number[] | null;
  recurrence_until: string | null;
  recurrence_until_school_end: boolean;
  skip_school_days_off: boolean;
  series_starts_at: string;
  series_ends_at: string;
  is_modified: boolean;
  all_day: boolean;
  reminder_minutes_before: number | null;
  remind_rides: boolean;
  unverified_fields: EventField[];
  viewer_ids: string[] | null;
  escort_mode: "single";
  pickup_mode: "single";
};

const BASE: Omit<
  FakeRow,
  | "title"
  | "starts_at"
  | "ends_at"
  | "occurrence_date"
  | "series_starts_at"
  | "series_ends_at"
> = {
  id: EVENT_ID,
  location: null,
  notes: null,
  visibility: "household",
  author_member_id: MEMBER.marco,
  escort_member_id: null,
  pickup_member_id: null,
  escort_undecided: false,
  pickup_undecided: false,
  member_ids: [MEMBER.marco],
  recurrence: "none",
  recurrence_weekdays: null,
  recurrence_until: null,
  recurrence_until_school_end: false,
  skip_school_days_off: false,
  is_modified: false,
  all_day: false,
  reminder_minutes_before: null,
  remind_rides: false,
  unverified_fields: [],
  viewer_ids: null,
  escort_mode: "single",
  pickup_mode: "single",
};

/** The event of `cb1-01`: Nuoto Sofia, every Wednesday, open on 18 November. Laura takes, Marco picks up. */
export const NUOTO: FakeRow = {
  ...BASE,
  title: "Nuoto Sofia",
  starts_at: "2026-11-18T16:00:00+00:00",
  ends_at: "2026-11-18T17:30:00+00:00",
  occurrence_date: "2026-11-18",
  location: "Piscina comunale",
  notes: "Portare cuffia e ciabatte",
  author_member_id: MEMBER.marco,
  escort_member_id: MEMBER.laura,
  pickup_member_id: MEMBER.marco,
  member_ids: [MEMBER.sofia],
  recurrence: "weekly",
  recurrence_weekdays: [3],
  recurrence_until: "2027-06-09",
  series_starts_at: "2026-11-04T16:00:00+00:00",
  series_ends_at: "2026-11-04T17:30:00+00:00",
  reminder_minutes_before: 30,
};

/** `ap1-39` with «Da decidere»: nobody picks up yet. */
export const NUOTO_DA_DECIDERE: FakeRow = {
  ...NUOTO,
  pickup_member_id: null,
  pickup_undecided: true,
};

/** `cb1-04`: the Call is «Solo io» (`busy`), Marco is the author. */
export const CALL: FakeRow = {
  ...BASE,
  title: "Call con Acme",
  starts_at: "2026-11-19T15:00:00+00:00",
  ends_at: "2026-11-19T16:00:00+00:00",
  occurrence_date: "2026-11-19",
  series_starts_at: "2026-11-19T15:00:00+00:00",
  series_ends_at: "2026-11-19T16:00:00+00:00",
  location: "In videochiamata",
  visibility: "busy",
  member_ids: [MEMBER.marco],
};

/** «Solo alcune persone»: Laura sees all, the others see «occupato». */
export const CALL_SELECTED: FakeRow = {
  ...CALL,
  visibility: "selected",
  viewer_ids: [MEMBER.laura],
};

/** Marco's dinner for the adults: does not repeat, no children, no rides section. */
export const CENA: FakeRow = {
  ...BASE,
  title: "Cena da Marta",
  starts_at: "2026-11-20T19:00:00+00:00",
  ends_at: "2026-11-20T21:30:00+00:00",
  occurrence_date: "2026-11-20",
  series_starts_at: "2026-11-20T19:00:00+00:00",
  series_ends_at: "2026-11-20T21:30:00+00:00",
  location: "Via Roma 12, Monza",
  notes: "Portare il dolce",
  member_ids: [MEMBER.marco, MEMBER.laura],
};

/** `mn1-26`: the phrase guessed the time and «per chi»; no children, so no rides section. */
export const DA_VERIFICARE: FakeRow = {
  ...BASE,
  title: "Cena con i nonni",
  starts_at: "2026-11-21T19:30:00+00:00",
  ends_at: "2026-11-21T21:30:00+00:00",
  occurrence_date: "2026-11-21",
  series_starts_at: "2026-11-21T19:30:00+00:00",
  series_ends_at: "2026-11-21T21:30:00+00:00",
  member_ids: [MEMBER.marco, MEMBER.laura],
  unverified_fields: ["time", "members"],
};

/** The Nuoto created by Laura: Marco is not the author. */
export const NUOTO_DI_LAURA: FakeRow = {
  ...NUOTO,
  author_member_id: MEMBER.laura,
};

export type DbError = { code: string; message: string };

export type CalendarLink = {
  is_imported: boolean;
  is_sent: boolean;
  provider: "google" | "outlook" | null;
  calendar_name: string | null;
};

/** An event that arrived from a linked calendar: read-only. */
export const IMPORTED_LINK: CalendarLink = {
  is_imported: true,
  is_sent: false,
  provider: "google",
  calendar_name: "Famiglia",
};

export type EventFake = {
  /** Lets the slow reads and writes go on */
  release: () => void;
  /** From now on every write fails with this database error (null: works again) */
  failWrites: (error: DbError | "network" | null) => void;
  /** The calls to the write functions, with their arguments */
  writes: () => { name: string; body: Record<string, unknown> }[];
  row: () => FakeRow | null;
};

export type EventFakeOptions = {
  row?: FakeRow;
  /** "slow": the read waits for release(); "error": it fails; "missing": no row (gone or not visible) */
  reads?: "ok" | "slow" | "error" | "missing";
  /** "slow": the writes wait for release() */
  writes?: "ok" | "slow";
  /** Where the event comes from (default: written in FamilyNest) */
  link?: CalendarLink;
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
};

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: CORS,
    body: JSON.stringify(body),
  });
}

export async function installEventFake(
  page: Page,
  options: EventFakeOptions = {},
): Promise<EventFake> {
  const reads = options.reads ?? "ok";
  const slowWrites = options.writes === "slow";
  const link = options.link ?? {
    is_imported: false,
    is_sent: false,
    provider: null,
    calendar_name: null,
  };
  let row: FakeRow | null =
    reads === "missing" ? null : { ...(options.row ?? NUOTO) };
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writeError: DbError | "network" | null = null;
  const writes: { name: string; body: Record<string, unknown> }[] = [];

  await page.route(
    /\/rest\/v1\/rpc\/(get_event_occurrence|get_event_calendar_link|update_event_occurrence|update_event|delete_event_occurrence|confirm_event_fields)(\?|$)/,
    async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers: CORS });
      }
      const name = /\/rpc\/([a-z_]+)/.exec(request.url())?.[1] ?? "";
      const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;

      if (name === "get_event_occurrence") {
        if (reads === "error") {
          return json(route, 500, { code: "XX000", message: "fake failure" });
        }
        if (reads === "slow") await released;
        return json(route, 200, row ? [row] : []);
      }
      if (name === "get_event_calendar_link") {
        return json(route, 200, row ? [link] : []);
      }

      writes.push({ name, body });
      if (slowWrites) await released;
      if (writeError === "network") return route.abort("failed");
      if (writeError) return json(route, 400, writeError);
      if (!row) {
        return json(route, 400, { code: "P0002", message: "event not found" });
      }

      if (name === "delete_event_occurrence") {
        row = null;
        return route.fulfill({ status: 204, headers: CORS, body: "" });
      }
      if (name === "confirm_event_fields") {
        row = { ...row, unverified_fields: [] };
        return route.fulfill({ status: 204, headers: CORS, body: "" });
      }

      // Both update functions: what the sheet sends becomes the event.
      const next: FakeRow = {
        ...row,
        title: String(body.p_title ?? row.title),
        starts_at: String(body.p_starts_at ?? row.starts_at),
        ends_at: String(body.p_ends_at ?? row.ends_at),
        location: (body.p_location as string | null) ?? null,
        notes: (body.p_notes as string | null) ?? null,
        escort_member_id: (body.p_escort_member_id as string | null) ?? null,
        pickup_member_id: (body.p_pickup_member_id as string | null) ?? null,
        escort_undecided: body.p_escort_undecided === true,
        pickup_undecided: body.p_pickup_undecided === true,
      };
      if (name === "update_event_occurrence") {
        next.is_modified = true;
        row = next;
        return route.fulfill({ status: 204, headers: CORS, body: "" });
      }
      next.visibility =
        (body.p_visibility as FakeRow["visibility"]) ?? row.visibility;
      next.member_ids = (body.p_member_ids as string[]) ?? row.member_ids;
      next.viewer_ids = (body.p_viewer_ids as string[] | undefined) ?? null;
      next.recurrence =
        (body.p_recurrence as FakeRow["recurrence"]) ?? row.recurrence;
      next.recurrence_weekdays =
        (body.p_recurrence_weekdays as number[] | null) ?? null;
      next.recurrence_until =
        (body.p_recurrence_until as string | null) ?? null;
      next.is_modified = false;
      row = next;
      return json(route, 200, [{ id: row.id, day: row.occurrence_date }]);
    },
  );

  return {
    release: () => release(),
    failWrites: (error) => {
      writeError = error;
    },
    writes: () => writes,
    row: () => row,
  };
}
