import { expect, test } from "@playwright/test";
import { createGoogleProvider } from "../../src/lib/calendar-sync/google-provider";
import { createOutlookProvider } from "../../src/lib/calendar-sync/outlook-provider";
import type { CalendarProvider } from "../../src/lib/calendar-sync/types";
import {
  CLIENT_ID,
  NOW,
  assertNoUnexpectedRequests,
  createMock,
  idToken,
} from "../fixtures/http-mock";

/*
 * #1139: the synchronisation never writes to Google or Outlook. Every operation
 * the service can ask an adapter is run here, with a full and an incremental
 * read, and every request is checked: GET to the calendar API, POST only to the
 * token and revocation services. Node only, no page, no network.
 */

const WINDOW = {
  from: new Date("2026-10-07T00:00:00Z"),
  to: new Date("2027-11-06T00:00:00Z"),
};

const exp = Math.floor(NOW.getTime() / 1000) + 3600;

const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE = "https://oauth2.googleapis.com/revoke";
const GOOGLE_API = "https://www.googleapis.com/calendar/v3";
const OUTLOOK_TOKEN =
  "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const GRAPH = "https://graph.microsoft.com/v1.0";

type Mock = ReturnType<typeof createMock>;

const CASES: Array<{
  name: string;
  create: (mock: Mock) => CalendarProvider;
  prepare: (mock: Mock) => void;
  posts: string[];
}> = [
  {
    name: "Google",
    create: (mock) => createGoogleProvider(mock.options()),
    prepare(mock) {
      const token = {
        json: {
          access_token: "access-1",
          refresh_token: "refresh-1",
          scope:
            "https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly",
          id_token: idToken({
            iss: "https://accounts.google.com",
            aud: CLIENT_ID,
            sub: "sub-1",
            email: "laura@example.com",
            exp,
          }),
        },
      };
      mock.on("POST", GOOGLE_TOKEN, token, token);
      mock.on("GET", /\/users\/me\/calendarList\?/, {
        json: { items: [{ id: "primary", accessRole: "owner" }] },
      });
      const page = { json: { nextSyncToken: "N", items: [] } };
      mock.on(
        "GET",
        new RegExp(`^${GOOGLE_API}/calendars/primary/events\\?`),
        page,
        page,
      );
      mock.on("POST", GOOGLE_REVOKE, { json: {} });
    },
    posts: [GOOGLE_TOKEN, GOOGLE_REVOKE],
  },
  {
    name: "Outlook",
    create: (mock) => createOutlookProvider(mock.options()),
    prepare(mock) {
      const token = {
        json: {
          access_token: "access-1",
          refresh_token: "refresh-1",
          scope: "openid profile email Calendars.Read",
          id_token: idToken({
            iss: "https://login.microsoftonline.com/t1/v2.0",
            aud: CLIENT_ID,
            tid: "t1",
            oid: "o1",
            email: "laura@example.com",
            exp,
          }),
        },
      };
      mock.on("POST", OUTLOOK_TOKEN, token, token);
      // The probe of the mailbox and the list of the calendars.
      mock.on("GET", /\/me\/calendars\?\$top=1&/, { json: { value: [] } });
      mock.on("GET", /\/me\/calendars\?\$select=/, {
        json: { value: [{ id: "primary", canEdit: true }] },
      });
      const page = {
        json: { "@odata.deltaLink": `${GRAPH}/delta?token=D`, value: [] },
      };
      mock.on("GET", /\/calendarView\/delta\?/, page);
      mock.on("GET", `${GRAPH}/delta?token=D`, page);
    },
    posts: [OUTLOOK_TOKEN],
  },
];

test.afterEach(assertNoUnexpectedRequests);

test.describe("calendari collegati: sola lettura (#1139)", () => {
  for (const { name, create, prepare, posts } of CASES) {
    test(`${name}: collegare, sincronizzare e revocare non scrive mai`, async () => {
      const mock = createMock();
      prepare(mock);
      const provider = create(mock);

      await provider.exchangeCode({
        code: "CODE",
        codeVerifier: "VERIFIER",
        redirectUri: "https://app.test/r",
      });
      const session = await provider.openSession("refresh-1");
      expect(Object.keys(session).sort()).toEqual([
        "listCalendars",
        "listEvents",
        "rotatedRefreshToken",
      ]);
      await session.listCalendars();
      const full = await session.listEvents({ id: "primary" }, WINDOW, null);
      expect(full.full).toBe(true);
      const next = await session.listEvents(
        { id: "primary" },
        WINDOW,
        full.cursor,
      );
      expect(next.full).toBe(false);
      await provider.revoke("refresh-1");

      const writes = mock.calls.filter(
        (call) => call.method !== "GET" && !posts.includes(call.url),
      );
      expect(writes).toEqual([]);
      const reads = mock.calls.filter((call) => call.method === "GET");
      expect(reads.length).toBeGreaterThan(2);
      mock.done();
    });
  }
});
