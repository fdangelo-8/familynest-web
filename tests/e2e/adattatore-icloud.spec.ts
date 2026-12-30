import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  isAppleEmail,
  normalizeAppPassword,
} from "../../src/lib/calendar-sync/app-password";
import { parseCalendarResource } from "../../src/lib/calendar-sync/icloud-ics";
import {
  createICloudProvider,
  type ICloudOptions,
} from "../../src/lib/calendar-sync/icloud-provider";
import {
  ProviderAuthError,
  ProviderTemporaryError,
} from "../../src/lib/calendar-sync/types";

/*
 * The iCloud adapter (#36, #1228) with recorded answers, invented data. Node
 * only, no page, no network.
 */

const EMAIL = "u.apple@example.test";
const PASSWORD = "abcd-efgh-ijkl-mnop";
const USER = { userId: "user-1" };
const SECRETS = [
  PASSWORD,
  "abcdefghijklmnop",
  PASSWORD.toUpperCase(),
  Buffer.from(`${EMAIL}:${PASSWORD}`).toString("base64"),
  EMAIL,
];
const NOW = new Date("2026-10-15T10:00:00Z");
const WINDOW = {
  from: new Date("2026-09-15T00:00:00Z"),
  to: new Date("2027-10-15T00:00:00Z"),
};

const recorded = (name: string) =>
  readFileSync(join(__dirname, "..", "fixtures", "icloud", name), "utf8");

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function eventsAnswer(...files: string[]): string {
  const items = files.map(
    (file, index) =>
      `<response><href>/100200300/calendars/casa/${index}.ics</href><propstat><prop>` +
      `<getetag>"v${index}"</getetag>` +
      `<calendar-data xmlns="urn:ietf:params:xml:ns:caldav">${escape(recorded(file))}</calendar-data>` +
      `</prop><status>HTTP/1.1 200 OK</status></propstat></response>`,
  );
  return `<?xml version="1.0"?><multistatus xmlns="DAV:">${items.join("")}</multistatus>`;
}

type Reply = { status?: number; body?: string; location?: string };
type Call = { method: string; url: string; body: string };

function fake(...replies: Array<Reply | "network">) {
  const calls: Call[] = [];
  const options: ICloudOptions = {
    now: () => NOW,
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({
        method: init?.method ?? "GET",
        url: String(input),
        body: String(init?.body ?? ""),
      });
      const reply = replies.shift();
      if (!reply || reply === "network") {
        throw new Error(`refused ${EMAIL} ${PASSWORD}`);
      }
      return new Response(reply.body ?? "", {
        status: reply.status ?? 207,
        headers: reply.location ? { location: reply.location } : {},
      });
    }) as typeof fetch,
  };
  return { calls, options };
}

const OPEN: Reply[] = [
  { body: recorded("principal.xml") },
  { body: recorded("home-set.xml") },
];

const credential = `${EMAIL}\n${PASSWORD}`;

async function failure(promise: Promise<unknown>): Promise<Error> {
  return promise.then(
    () => {
      throw new Error("expected a failure");
    },
    (error: Error) => error,
  );
}

test.describe("iCloud: password per app e mail", () => {
  test("la password si porta nella forma canonica", () => {
    for (const raw of [
      PASSWORD,
      "abcdefghijklmnop",
      "ABCD EFGH IJKL MNOP",
      " Abcd-Efgh-Ijkl-Mnop\n",
    ]) {
      expect(normalizeAppPassword(raw), raw).toBe(PASSWORD);
    }
    for (const raw of ["", "abcd-efgh-ij", "abcd-efgh-ijkl-mno1", 3, null]) {
      expect(normalizeAppPassword(raw)).toBeNull();
    }
  });

  test("la mail si ripulisce o si rifiuta", () => {
    expect(isAppleEmail(`  ${EMAIL} `)).toBe(EMAIL);
    for (const raw of [
      "",
      "u.apple@example",
      "@example.test",
      "u@@example.test",
      "u apple@example.test",
      "u:apple@example.test",
      `${"a".repeat(250)}@b.it`,
      null,
    ]) {
      expect(isAppleEmail(raw), String(raw)).toBeNull();
    }
  });
});

test.describe("iCloud: collegamento (#36 CA-18)", () => {
  test("l'account si riconosce dal percorso del principale", async () => {
    const { options, calls } = fake(OPEN[0] as Reply);
    const result = await createICloudProvider(options).verifyCredentials(
      EMAIL,
      PASSWORD,
      USER,
    );
    expect(result).toEqual({
      account: { id: "/100200300/principal/", email: EMAIL },
      credential,
    });
    expect(calls).toHaveLength(1);
  });

  const cases: Array<[string, Reply | "network", new () => Error]> = [
    ["401", { status: 401 }, ProviderAuthError],
    ["403", { status: 403 }, ProviderAuthError],
    ["404, conta come rifiuto", { status: 404 }, ProviderAuthError],
    ["429", { status: 429 }, ProviderTemporaryError],
    ["500", { status: 500 }, ProviderTemporaryError],
    ["503", { status: 503 }, ProviderTemporaryError],
    ["rete", "network", ProviderTemporaryError],
    ["200, conta come rifiuto", { status: 200 }, ProviderAuthError],
    [
      "risposta illeggibile, conta come rifiuto",
      { body: "<html>" },
      ProviderAuthError,
    ],
    [
      "DOCTYPE, conta come rifiuto",
      { body: "<!DOCTYPE x><multistatus/>" },
      ProviderAuthError,
    ],
    [
      "senza current-user-principal, conta come rifiuto",
      { body: '<multistatus xmlns="DAV:"/>' },
      ProviderAuthError,
    ],
    [
      "id troppo lungo, conta come rifiuto",
      {
        body: recorded("principal.xml").replaceAll(
          "100200300",
          "1".repeat(300),
        ),
      },
      ProviderAuthError,
    ],
    [
      "rimando fuori da iCloud, conta come rifiuto",
      { status: 302, location: "https://example.test/" },
      ProviderAuthError,
    ],
  ];

  for (const [name, reply, kind] of cases) {
    test(`${name}: errore senza dati`, async () => {
      const { options, calls } = fake(reply);
      const written: string[] = [];
      const methods = ["log", "info", "warn", "error", "debug"] as const;
      const saved = methods.map((method) => console[method]);
      for (const method of methods) {
        console[method] = (...args: unknown[]) => written.push(String(args));
      }
      let error: Error;
      try {
        error = await failure(
          createICloudProvider(options).verifyCredentials(
            EMAIL,
            PASSWORD,
            USER,
          ),
        );
      } finally {
        methods.forEach((method, i) => {
          console[method] = saved[i] as typeof console.log;
        });
      }
      expect(error).toBeInstanceOf(kind);
      expect(error.cause).toBeUndefined();
      expect(written).toEqual([]);
      for (const secret of SECRETS) {
        expect(`${error.message} ${error.stack}`).not.toContain(secret);
      }
      // Nothing is sent anywhere else.
      expect(calls).toHaveLength(1);
    });
  }

  test("troppi rimandi: conta come rifiuto", async () => {
    const hop = { status: 302, location: "https://p01-caldav.icloud.com/" };
    const { options } = fake(hop, hop, hop, hop);
    await expect(
      createICloudProvider(options).verifyCredentials(EMAIL, PASSWORD, USER),
    ).rejects.toBeInstanceOf(ProviderAuthError);
  });

  test("mail o password non valide: nessuna richiesta ad Apple", async () => {
    const { options, calls } = fake();
    const provider = createICloudProvider(options);
    for (const [email, password] of [
      [`${EMAIL}\nx`, PASSWORD],
      [EMAIL, `${PASSWORD}\nx`],
    ] as const) {
      await expect(
        provider.verifyCredentials(email, password, USER),
      ).rejects.toBeInstanceOf(ProviderAuthError);
    }
    expect(calls).toHaveLength(0);
  });

  test("tempo scaduto: Apple non ha risposto", async () => {
    const options: ICloudOptions = {
      now: () => NOW,
      timeoutMs: 20,
      fetch: ((_input: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        })) as typeof fetch,
    };
    // Keeps Node alive: the timer of `AbortSignal.timeout` does not.
    const alive = setTimeout(() => {}, 5_000);
    try {
      await expect(
        createICloudProvider(options).verifyCredentials(EMAIL, PASSWORD, USER),
      ).rejects.toBeInstanceOf(ProviderTemporaryError);
    } finally {
      clearTimeout(alive);
    }
  });
});

test.describe("iCloud: lettura (#36 CA-21, CA-22)", () => {
  test("calendari ed eventi, solo PROPFIND e REPORT su HTTPS", async () => {
    const { options, calls } = fake(
      ...OPEN,
      { body: recorded("calendars.xml") },
      { body: recorded("sync-token.xml") },
      { body: eventsAnswer("events.ics", "series.ics") },
      // Nothing changed, then something did.
      {
        body: '<multistatus xmlns="DAV:"><sync-token>token-2</sync-token></multistatus>',
      },
      {
        body: '<multistatus xmlns="DAV:"><response><href>/x.ics</href><status>HTTP/1.1 404 Not Found</status></response></multistatus>',
      },
      { body: recorded("sync-token.xml") },
      { body: eventsAnswer("series.ics") },
      // The token is no longer accepted: the whole window again.
      {
        status: 403,
        body: '<error xmlns="DAV:"><valid-sync-token/></error>',
      },
      { body: recorded("sync-token.xml") },
      { body: eventsAnswer("series.ics") },
    );
    const session = await createICloudProvider(options).openSession(credential);

    expect(await session.listCalendars()).toEqual([
      {
        id: "/100200300/calendars/famiglia/",
        name: "Famiglia & amici",
        isPrimary: false,
        isReadOnly: false,
      },
      {
        id: "/100200300/calendars/casa/",
        name: "Casa",
        isPrimary: true,
        isReadOnly: false,
      },
      {
        id: "/100200300/calendars/anna/",
        name: "Condiviso da Anna",
        isPrimary: false,
        isReadOnly: true,
      },
    ]);

    const casa = { id: "/100200300/calendars/casa/" };
    const full = await session.listEvents(casa, WINDOW, null);
    expect(full.full).toBe(true);
    const byTitle = new Map(full.events.map((e) => [e.title, e]));

    expect(byTitle.get("Cena, prima del cambio d'ora")).toEqual({
      id: "summer",
      occurrenceKey: "",
      version: '"v0"',
      title: "Cena, prima del cambio d'ora",
      location: "Casa di Anna",
      startsAt: "2026-10-24T18:00:00.000Z",
      endsAt: "2026-10-24T20:00:00.000Z",
      declined: false,
      isPrivate: true,
      isFree: false,
    });
    expect(
      byTitle.get(
        "Cena dopo il cambio d'ora con un titolo lungo che il server spezza su due righe",
      ),
    ).toMatchObject({
      startsAt: "2026-10-25T19:00:00.000Z",
      endsAt: "2026-10-25T20:30:00.000Z",
      isFree: true,
      status: "cancelled",
    });
    expect(byTitle.get("Gita")).toMatchObject({
      allDay: true,
      startDate: "2026-11-10",
      endDate: "2026-11-11",
    });
    expect(byTitle.get("Riunione")).toMatchObject({ declined: true });

    const swims = full.events
      .filter((e) => e.id === "swim")
      .sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));
    expect(swims.map((e) => [e.occurrenceKey, e.startsAt])).toEqual([
      ["2026-10-20T15:00:00.000Z", "2026-10-20T15:00:00.000Z"],
      // The clock changes: still 17:00 in Rome.
      ["2026-10-27T16:00:00.000Z", "2026-10-27T16:00:00.000Z"],
      ["2026-11-03T16:00:00.000Z", "2026-11-04T17:30:00.000Z"],
      ["2026-11-10T16:00:00.000Z", "2026-11-10T16:00:00.000Z"],
    ]);

    const written = JSON.stringify(full.events);
    for (const never of [
      "Portare il dolce",
      "Promemoria",
      "anna@",
      "allegato",
      "example.test/link",
    ]) {
      expect(written).not.toContain(never);
    }

    const same = await session.listEvents(casa, WINDOW, full.cursor);
    expect(same).toMatchObject({ events: [], full: false });
    expect(same.cursor).toContain("token-2");

    const changed = await session.listEvents(casa, WINDOW, same.cursor);
    expect(changed.full).toBe(true);
    expect(changed.events).toHaveLength(4);

    const expired = await session.listEvents(casa, WINDOW, changed.cursor);
    expect(expired.full).toBe(true);

    expect(new Set(calls.map((c) => c.method))).toEqual(
      new Set(["PROPFIND", "REPORT"]),
    );
    for (const call of calls) {
      expect(new URL(call.url).protocol).toBe("https:");
      expect(new URL(call.url).hostname).toMatch(/caldav\.icloud\.com$/);
    }
  });

  test("password rifiutata durante la lettura: da ricollegare", async () => {
    const { options } = fake({ status: 401 });
    await expect(
      createICloudProvider(options).openSession(credential),
    ).rejects.toBeInstanceOf(ProviderAuthError);
  });

  test("una risposta illeggibile durante la lettura è temporanea", async () => {
    for (const reply of [{ status: 200 }, { body: "<html>" }]) {
      const { options } = fake(reply);
      await expect(
        createICloudProvider(options).openSession(credential),
      ).rejects.toBeInstanceOf(ProviderTemporaryError);
    }
  });

  test("un 404 durante la lettura non chiede di ricollegare", async () => {
    const { options } = fake(...OPEN, { status: 404 });
    const session = await createICloudProvider(options).openSession(credential);
    await expect(session.listCalendars()).rejects.toBeInstanceOf(
      ProviderTemporaryError,
    );
  });
});

test.describe("iCloud: serie non espanse dal server", () => {
  const starts = (rule: string, extra = "") =>
    parseCalendarResource(
      [
        "BEGIN:VCALENDAR",
        "BEGIN:VEVENT",
        "UID:s",
        "DTSTART;TZID=Europe/Rome:20261006T090000",
        `RRULE:${rule}`,
        extra,
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n"),
      { accountEmail: EMAIL, window: WINDOW },
    ).map((e) => e.startsAt?.slice(0, 10));

  test("frequenze, BYDAY, UNTIL, COUNT ed EXDATE", () => {
    expect(starts("FREQ=DAILY;INTERVAL=2;COUNT=3")).toEqual([
      "2026-10-06",
      "2026-10-08",
      "2026-10-10",
    ]);
    expect(
      starts(
        "FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261015T235959Z",
        "EXDATE;TZID=Europe/Rome:20261008T090000",
      ),
    ).toEqual(["2026-10-06", "2026-10-13", "2026-10-15"]);
    expect(starts("FREQ=MONTHLY;BYDAY=1TU;COUNT=3")).toEqual([
      "2026-10-06",
      "2026-11-03",
      "2026-12-01",
    ]);
    expect(
      starts("FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=2"),
    ).toEqual(["2026-10-30", "2026-11-30"]);
    expect(starts("FREQ=YEARLY;COUNT=3")).toEqual(["2026-10-06", "2027-10-06"]);
  });
});
