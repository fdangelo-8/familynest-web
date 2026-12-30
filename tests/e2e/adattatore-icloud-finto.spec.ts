import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  applyFakeControl,
  createFakeProvider,
} from "../../src/lib/calendar-sync/fake-provider";
import {
  createICloudProvider,
  type ICloudOptions,
} from "../../src/lib/calendar-sync/icloud-provider";
import {
  isProviderConfigured,
  providerFor,
  providerForNewLink,
} from "../../src/lib/calendar-sync/providers";
import {
  ProviderAuthError,
  ProviderTemporaryError,
  ProviderUnavailableError,
} from "../../src/lib/calendar-sync/types";

/*
 * The fake iCloud, the choice of the provider and what the module may never
 * write (#36, #1228). Node only: no page, no server, no network.
 */

const EMAIL = "u.apple@example.test";
const PASSWORD = "abcd-efgh-ijkl-mnop";
const SECRETS = [
  PASSWORD,
  "abcdefghijklmnop",
  PASSWORD.toUpperCase(),
  Buffer.from(`${EMAIL}:${PASSWORD}`).toString("base64"),
  EMAIL,
];

/** Runs `body` and gives back everything written to console and streams. */
async function captured(body: () => Promise<void>): Promise<string> {
  const written: string[] = [];
  const methods = ["log", "info", "warn", "error", "debug", "trace"] as const;
  const savedConsole = methods.map((method) => console[method]);
  const streams = [process.stdout, process.stderr];
  const savedWrite = streams.map((stream) => stream.write);
  for (const method of methods) {
    console[method] = (...args: unknown[]) => written.push(String(args));
  }
  for (const stream of streams) {
    stream.write = ((chunk: unknown) => {
      written.push(String(chunk));
      return true;
    }) as typeof stream.write;
  }
  try {
    await body();
  } finally {
    methods.forEach((method, i) => {
      console[method] = savedConsole[i] as typeof console.log;
    });
    streams.forEach((stream, i) => {
      stream.write = savedWrite[i] as typeof stream.write;
    });
  }
  return written.join("\n");
}

test("CA-18, CA-22: rifiuto, rete, tempo scaduto e risposta illeggibile non scrivono password né mail", async () => {
  const calls: Array<{ method: string; url: string }> = [];
  const answering =
    (answer: (signal?: AbortSignal) => Promise<Response>) =>
    async (input: unknown, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url: String(input) });
      return answer(init?.signal ?? undefined);
    };
  const failures: Array<[ICloudOptions["fetch"], new () => Error]> = [
    [
      answering(async () => new Response("", { status: 401 })),
      ProviderAuthError,
    ],
    [
      answering(async () => {
        throw new Error(`refused ${SECRETS.join(" ")}`);
      }),
      ProviderTemporaryError,
    ],
    [
      answering(
        (signal) =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener("abort", () =>
              reject(new Error(`timeout ${SECRETS.join(" ")}`)),
            );
          }),
      ),
      ProviderTemporaryError,
    ],
    [
      answering(
        async () =>
          new Response(`<broken ${SECRETS.join(" ")}`, { status: 207 }),
      ),
      ProviderAuthError,
    ],
  ];

  const errors: Array<[unknown, new () => Error]> = [];
  // Keeps Node alive: the timer of `AbortSignal.timeout` does not.
  const alive = setTimeout(() => {}, 10_000);
  let written: string;
  try {
    written = await captured(async () => {
      for (const [fetch, kind] of failures) {
        const provider = createICloudProvider({
          fetch,
          now: () => new Date(),
          timeoutMs: 20,
        });
        const error = await provider
          .verifyCredentials(EMAIL, PASSWORD, { userId: "user-1" })
          .then(
            () => null,
            (caught: unknown) => caught,
          );
        errors.push([error, kind]);
      }
    });
  } finally {
    clearTimeout(alive);
  }

  expect(errors).toHaveLength(4);
  for (const [error, kind] of errors) {
    expect(error).toBeInstanceOf(kind);
    const { message, stack, cause } = error as Error;
    expect(cause).toBeUndefined();
    for (const secret of SECRETS) {
      expect(`${message}\n${stack}`).not.toContain(secret);
    }
  }
  for (const secret of SECRETS) expect(written).not.toContain(secret);
  // Linking too only reads, over HTTPS.
  for (const call of calls) {
    expect(call.method).toBe("PROPFIND");
    expect(new URL(call.url).protocol).toBe("https:");
  }
});

test("revoca iCloud: nessuna chiamata ad Apple, né vera né finta", async () => {
  let calls = 0;
  const real = createICloudProvider({
    fetch: async () => {
      calls += 1;
      return new Response("", { status: 207 });
    },
    now: () => new Date(),
  });
  const fake = createFakeProvider("icloud");
  for (const provider of [real, fake]) {
    expect(provider.kind).toBe("password");
    expect(provider.canRevoke).toBe(false);
    await provider.revoke(`${EMAIL}\n${PASSWORD}`);
  }
  expect(calls).toBe(0);
});

test.describe("iCloud finto", () => {
  function prepared() {
    const userId = randomUUID();
    const setup = applyFakeControl({
      action: "setup",
      userId,
      provider: "icloud",
      email: EMAIL,
      appPassword: PASSWORD,
      calendars: [
        { id: "casa", name: "Casa", primary: true },
        { id: "anna", name: "Condiviso da Anna", readOnly: true },
        { id: "spesa", name: "Spesa", todoOnly: true },
      ],
    });
    expect(setup.ok).toBe(true);
    return {
      userId,
      provider: createFakeProvider("icloud"),
      log: () => applyFakeControl({ action: "log", userId }).log ?? [],
      fail: (failure: Record<string, unknown>) =>
        applyFakeControl({
          action: "fail",
          userId,
          provider: "icloud",
          email: EMAIL,
          ...failure,
        }),
      reset: () => applyFakeControl({ action: "reset", userId }),
    };
  }

  test("senza password per app l'account non si prepara", () => {
    expect(
      applyFakeControl({
        action: "setup",
        userId: randomUUID(),
        provider: "icloud",
        email: EMAIL,
        calendars: [],
      }).ok,
    ).toBe(false);
  });

  test("accetta solo la password canonica e il registro non la contiene", async () => {
    const fake = prepared();
    const who = { userId: fake.userId };
    try {
      for (const [email, password] of [
        [EMAIL, "abcdefghijklmnop"],
        [EMAIL, PASSWORD.toUpperCase()],
        [EMAIL, "zzzz-zzzz-zzzz-zzzz"],
        ["altro@example.test", PASSWORD],
      ] as const) {
        await expect(
          fake.provider.verifyCredentials(email, password, who),
        ).rejects.toBeInstanceOf(ProviderAuthError);
      }
      // Another user of the app does not see the prepared account.
      await expect(
        fake.provider.verifyCredentials(EMAIL, PASSWORD, {
          userId: randomUUID(),
        }),
      ).rejects.toBeInstanceOf(ProviderAuthError);

      const linked = await fake.provider.verifyCredentials(
        EMAIL,
        PASSWORD,
        who,
      );
      expect(linked.account.email).toBe(EMAIL);

      const session = await fake.provider.openSession(linked.credential);
      expect((await session.listCalendars()).map((c) => c.name)).toEqual([
        "Casa",
        "Condiviso da Anna",
      ]);

      const log = fake.log();
      expect(log.map((e) => [e.action, e.outcome])).toEqual([
        ["login", "refused"],
        ["login", "refused"],
        ["login", "refused"],
        ["login", "refused"],
        ["login", "ok"],
      ]);
      for (const secret of SECRETS.slice(0, 4)) {
        expect(JSON.stringify(log)).not.toContain(secret);
      }
      expect(JSON.stringify(log)).not.toContain("zzzz-zzzz-zzzz-zzzz");
    } finally {
      fake.reset();
    }
  });

  test("non raggiungibile e password rifiutata da un'ora in poi", async () => {
    const fake = prepared();
    const who = { userId: fake.userId };
    try {
      const { credential } = await fake.provider.verifyCredentials(
        EMAIL,
        PASSWORD,
        who,
      );

      fake.fail({ unreachable: true });
      await expect(
        fake.provider.verifyCredentials(EMAIL, PASSWORD, who),
      ).rejects.toBeInstanceOf(ProviderTemporaryError);
      await expect(
        fake.provider.openSession(credential),
      ).rejects.toBeInstanceOf(ProviderTemporaryError);

      fake.fail({
        unreachable: false,
        refuseFrom: new Date(Date.now() - 1_000).toISOString(),
      });
      await expect(
        fake.provider.verifyCredentials(EMAIL, PASSWORD, who),
      ).rejects.toBeInstanceOf(ProviderAuthError);
      await expect(
        fake.provider.openSession(credential),
      ).rejects.toBeInstanceOf(ProviderAuthError);

      fake.fail({ refuseFrom: null });
      await expect(
        fake.provider.openSession(credential),
      ).resolves.toBeDefined();

      expect(fake.log().map((e) => e.outcome)).toEqual([
        "ok",
        "unavailable",
        "refused",
      ]);
    } finally {
      fake.reset();
    }
  });
});

test.describe("iCloud: scelta del fornitore (#36 CA-28)", () => {
  const NAMES = [
    "CALENDAR_FAKE_PROVIDER",
    "VERCEL",
    "VERCEL_ENV",
    "CALENDAR_ENCRYPTION_KEY",
    "CALENDAR_ENCRYPTION_KEY_VERSION",
  ] as const;
  const saved = new Map<string, string | undefined>();

  test.beforeEach(() => {
    for (const name of NAMES) {
      saved.set(name, process.env[name]);
      delete process.env[name];
    }
  });

  test.afterEach(() => {
    for (const name of NAMES) {
      const value = saved.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  test("CA-28: senza la chiave di cifratura iCloud non è configurato, con la chiave sì", () => {
    expect(isProviderConfigured("icloud")).toBe(false);
    process.env.CALENDAR_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString(
      "base64",
    );
    // No OAuth client of its own: the key is enough.
    expect(isProviderConfigured("icloud")).toBe(true);
  });

  test("CA-28: in produzione, anche con la variabile del finto, risponde quello vero", async () => {
    process.env.CALENDAR_FAKE_PROVIDER = "1";
    process.env.VERCEL_ENV = "production";

    expect(() => providerFor("icloud", true)).toThrow(ProviderUnavailableError);
    const { provider, isFake } = providerForNewLink("icloud");
    expect(isFake).toBe(false);

    // The real one asks Apple; `fetch` is replaced, nothing leaves.
    const asked: string[] = [];
    const savedFetch = globalThis.fetch;
    globalThis.fetch = (async (input: unknown) => {
      asked.push(String(input));
      return new Response("", { status: 401 });
    }) as typeof fetch;
    try {
      await expect(
        provider.verifyCredentials(EMAIL, PASSWORD, { userId: "user-1" }),
      ).rejects.toBeInstanceOf(ProviderAuthError);
    } finally {
      globalThis.fetch = savedFetch;
    }
    expect(asked).toEqual(["https://caldav.icloud.com/"]);
  });
});
