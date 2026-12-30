/*
 * The logic of `POST /api/account-jobs-health` (#660, #1339): has one of the
 * automatic jobs of the accounts stopped? No `next/server` and no
 * administrative client here: the function that reads the database is passed
 * in, so the tests call this with a fake one.
 *
 * Nothing here logs. The answer says only the names of the failed checks:
 * never the secret, a message of the database or data of a Nest. It never
 * depends on the session of who calls.
 */
import { secretsMatch } from "./secrets-match";

const JOB = "account-jobs";

export type AccountJobsCheck =
  "consent_key" | "repeated_errors" | "not_running" | "database";

export type AccountJobsHealthBody = {
  job: typeof JOB;
  ok: boolean;
  failing: AccountJobsCheck[];
};

export type AccountJobsHealthInput = {
  method: string;
  authorization: string | null;
  expectedSecret: string | null;
  /** Calls `get_account_jobs_health`. */
  readHealth: () => PromiseLike<{ data: unknown; error: unknown }>;
};

export type AccountJobsHealthResult = {
  status: 200 | 401 | 405 | 503;
  /** `null` means an empty body. */
  body: AccountJobsHealthBody | null;
  headers: Record<string, string>;
};

const NO_STORE = { "Cache-Control": "no-store" };

function empty(
  status: 401 | 405 | 503,
  headers: Record<string, string> = {},
): AccountJobsHealthResult {
  return { status, body: null, headers: { ...NO_STORE, ...headers } };
}

/** Exactly one row with three booleans, otherwise the database has failed. */
function failingChecks(data: unknown): AccountJobsCheck[] {
  if (!Array.isArray(data) || data.length !== 1) return ["database"];
  const row = data[0] as Record<string, unknown> | null;
  const keyPresent = row?.key_present;
  const repeatedErrors = row?.repeated_errors;
  const notRunning = row?.not_running;
  if (
    typeof keyPresent !== "boolean" ||
    typeof repeatedErrors !== "boolean" ||
    typeof notRunning !== "boolean"
  ) {
    return ["database"];
  }
  const failing: AccountJobsCheck[] = [];
  if (!keyPresent) failing.push("consent_key");
  if (repeatedErrors) failing.push("repeated_errors");
  if (notRunning) failing.push("not_running");
  return failing;
}

export async function handleAccountJobsHealth({
  method,
  authorization,
  expectedSecret,
  readHealth,
}: AccountJobsHealthInput): Promise<AccountJobsHealthResult> {
  if (method !== "POST") return empty(405, { Allow: "POST" });
  // Without the secret the route never runs open.
  if (!expectedSecret) return empty(503);
  const given = /^Bearer (.+)$/.exec(authorization ?? "")?.[1];
  if (!given || !secretsMatch(given, expectedSecret)) return empty(401);

  let failing: AccountJobsCheck[];
  try {
    const { data, error } = await readHealth();
    failing = error ? ["database"] : failingChecks(data);
  } catch {
    failing = ["database"];
  }
  const ok = failing.length === 0;
  return {
    status: ok ? 200 : 503,
    body: { job: JOB, ok, failing },
    headers: { ...NO_STORE },
  };
}
