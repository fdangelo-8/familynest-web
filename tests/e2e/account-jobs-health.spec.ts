import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { handleAccountJobsHealth } from "../../src/lib/account-jobs-health";
import { getAccountJobsHealthSecret } from "../../src/lib/env";

// The monitoring of the account jobs (#660 part 1, #1339, CA-1…CA-10), on the
// function of the route with a fake `readHealth` that counts the calls. No
// database and no page: the server of the tests has no secret for this route.
//
// These tests run on the desktop project only: a second run on mobile would
// prove nothing more.

test.beforeEach(({}, testInfo) => {
  test.skip(
    testInfo.project.name !== "desktop",
    "Prove senza pagina: una sola volta, sul progetto desktop",
  );
});

// Throwaway values, new at every run.
const SECRET = randomBytes(32).toString("hex");
const WRONG = randomBytes(32).toString("hex");

const HEALTHY = {
  key_present: true,
  repeated_errors: false,
  not_running: false,
};

function fakeHealth(answer: { data: unknown; error: unknown }) {
  const calls = { count: 0 };
  const readHealth = async () => {
    calls.count += 1;
    return answer;
  };
  return { calls, readHealth };
}

async function call(options: {
  method?: string;
  authorization?: string | null;
  expectedSecret?: string | null;
  data?: unknown;
  error?: unknown;
}) {
  const { calls, readHealth } = fakeHealth({
    data: options.data === undefined ? [HEALTHY] : options.data,
    error: options.error ?? null,
  });
  const result = await handleAccountJobsHealth({
    method: options.method ?? "POST",
    authorization:
      options.authorization === undefined
        ? `Bearer ${SECRET}`
        : options.authorization,
    expectedSecret:
      options.expectedSecret === undefined ? SECRET : options.expectedSecret,
    readHealth,
  });
  // CA-8: only these keys (or no body), never the secret, never cached.
  if (result.body) {
    expect(Object.keys(result.body).sort()).toEqual(["failing", "job", "ok"]);
  }
  expect(JSON.stringify(result)).not.toContain(SECRET);
  expect(result.headers["Cache-Control"]).toBe("no-store");
  return { ...result, calls: calls.count };
}

test("CA-1: tutto a posto risponde 200", async () => {
  const result = await call({});
  expect(result.status).toBe(200);
  expect(result.body).toEqual({ job: "account-jobs", ok: true, failing: [] });
  expect(result.calls).toBe(1);
});

test("CA-2: chiave assente risponde 503 con consent_key", async () => {
  const result = await call({ data: [{ ...HEALTHY, key_present: false }] });
  expect(result.status).toBe(503);
  expect(result.body).toEqual({
    job: "account-jobs",
    ok: false,
    failing: ["consent_key"],
  });
});

test("CA-3: i tre controlli falliti, in ordine fisso", async () => {
  const result = await call({
    data: [{ not_running: true, repeated_errors: true, key_present: false }],
  });
  expect(result.status).toBe(503);
  expect(result.body?.failing).toEqual([
    "consent_key",
    "repeated_errors",
    "not_running",
  ]);
});

const FAKE_MESSAGE = "permission denied for persona@example.test";
const BROKEN = [
  { name: "errore", data: null, error: { message: FAKE_MESSAGE } },
  { name: "zero righe", data: [] },
  { name: "due righe", data: [HEALTHY, HEALTHY] },
  { name: "un valore null", data: [{ ...HEALTHY, not_running: null }] },
];

for (const { name, data, error } of BROKEN) {
  test(`CA-4: ${name} risponde 503 con database`, async () => {
    const result = await call({ data, error });
    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      job: "account-jobs",
      ok: false,
      failing: ["database"],
    });
    expect(JSON.stringify(result)).not.toContain("example.test");
  });
}

test("CA-4: una lettura che lancia risponde 503 con database", async () => {
  const result = await handleAccountJobsHealth({
    method: "POST",
    authorization: `Bearer ${SECRET}`,
    expectedSecret: SECRET,
    readHealth: async () => {
      throw new Error(FAKE_MESSAGE);
    },
  });
  expect(result.status).toBe(503);
  expect(result.body?.failing).toEqual(["database"]);
  expect(JSON.stringify(result)).not.toContain("example.test");
});

test("CA-5: senza il segreto giusto risponde 401 e non legge", async () => {
  for (const authorization of [
    null,
    "",
    "Bearer ",
    `Bearer ${WRONG}`,
    `Bearer ${SECRET}x`,
    `Basic ${SECRET}`,
    SECRET,
  ]) {
    const result = await call({ authorization });
    expect(result.status).toBe(401);
    expect(result.body).toBeNull();
    expect(result.calls).toBe(0);
  }
});

test("CA-6: segreto assente o troppo corto risponde 503 vuoto", async () => {
  const name = "ACCOUNT_JOBS_HEALTH_SECRET";
  const previous = process.env[name];
  try {
    for (const configured of [undefined, "", SECRET.slice(0, 31)]) {
      if (configured === undefined) delete process.env[name];
      else process.env[name] = configured;
      const result = await call({
        expectedSecret: getAccountJobsHealthSecret(),
        authorization: `Bearer ${configured ?? SECRET}`,
      });
      expect(result.status).toBe(503);
      expect(result.body).toBeNull();
      expect(result.calls).toBe(0);
    }
    process.env[name] = SECRET.slice(0, 32);
    expect(getAccountJobsHealthSecret()).toBe(SECRET.slice(0, 32));
  } finally {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  }
});

test("CA-7: gli altri metodi rispondono 405 e non leggono", async () => {
  for (const method of ["GET", "HEAD", "PUT", "PATCH", "DELETE"]) {
    for (const expectedSecret of [SECRET, null]) {
      const result = await call({ method, expectedSecret });
      expect(result.status).toBe(405);
      expect(result.headers.Allow).toBe("POST");
      expect(result.body).toBeNull();
      expect(result.calls).toBe(0);
    }
  }
});

test("CA-9: la rotta passa tutti i metodi alla funzione", () => {
  const source = readFileSync(
    join(process.cwd(), "src/app/api/account-jobs-health/route.ts"),
    "utf8",
  );
  for (const method of ["POST", "GET", "PUT", "PATCH", "DELETE"]) {
    expect(source).toContain(`handle as ${method},`);
  }
  expect(source).toContain("await handleAccountJobsHealth(");
  expect([...source.matchAll(/\.rpc\("(\w+)"/g)].map((m) => m[1])).toEqual([
    "get_account_jobs_health",
  ]);
  expect(source).not.toContain(".from(");
});

test("CA-10: una sessione di un Nest senza il segreto riceve 401", async () => {
  // A session token has the shape of a JWT: it is not the secret. The function
  // receives no cookie and no user, so it cannot answer by the session.
  const token = ["header", "payload", "signature"]
    .map((part) => Buffer.from(part).toString("base64url"))
    .join(".");
  const result = await call({ authorization: `Bearer ${token}` });
  expect(result.status).toBe(401);
  expect(result.body).toBeNull();
  expect(result.calls).toBe(0);
});
