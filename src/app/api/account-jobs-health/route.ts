import { NextResponse, type NextRequest } from "next/server";
import { handleAccountJobsHealth } from "@/lib/account-jobs-health";
import { getAccountJobsHealthSecret } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * The monitoring of the automatic jobs of the accounts (#660, #1339): a
 * scheduled workflow calls it with `POST` and a secret of its own as bearer
 * token. All the rules are in `handleAccountJobsHealth`; here every method is
 * passed to it, so any other method gets 405 with `no-store`.
 */
async function handle(request: NextRequest) {
  const { status, body, headers } = await handleAccountJobsHealth({
    method: request.method,
    authorization: request.headers.get("authorization"),
    expectedSecret: getAccountJobsHealthSecret(),
    readHealth: () => createAdminClient().rpc("get_account_jobs_health"),
  });
  return body
    ? NextResponse.json(body, { status, headers })
    : new NextResponse(null, { status, headers });
}

export {
  handle as DELETE,
  handle as GET,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
