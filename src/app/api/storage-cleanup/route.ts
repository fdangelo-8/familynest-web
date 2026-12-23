import { after, NextResponse, type NextRequest } from "next/server";
import { secretsMatch } from "@/lib/calendar-sync/crypto";
import { getStorageCleanupSecret } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * The cleanup of the files of the documents (#764). The scheduled job of the
 * database (pg_cron every 15 minutes, with pg_net) calls it with
 * `POST` and the secret of the Vault as bearer token. Same behaviour as
 * `api/calendar-sync`:
 *
 * - the secret is compared in constant time, and a wrong, missing or malformed
 *   secret gets the same 401 with an empty body;
 * - without the secret in the environment the route answers 503 and does
 *   nothing: it never runs open;
 * - only POST exists (any other method answers 405);
 * - the answer is 202 at once and the work goes on after it (`after`). The
 *   answer never says anything of the work: no path, id, name or message of
 *   Storage is written in the answer or in the logs.
 *
 * The work: ask the database which files of the bucket `documents` have no row
 * any more (`list_document_files_to_remove`) and remove them, until the list is
 * empty or the time is over. The names of the documents are never read.
 */
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
// Leaves room to answer before the function is stopped.
const BUDGET_MS = 50_000;
const BATCH = 100;

async function removeOrphanFiles(deadline: number): Promise<void> {
  const admin = createAdminClient();
  while (Date.now() < deadline) {
    const { data, error } = await admin.rpc("list_document_files_to_remove", {
      p_limit: BATCH,
    });
    if (error || !data || data.length === 0) return;
    const { data: removed, error: removeError } = await admin.storage
      .from("documents")
      .remove(data.map((row) => row.object_path));
    // Stops at the first error, and when nothing was removed (it would ask for
    // the same files again): the next run tries again.
    if (removeError || !removed || removed.length === 0) return;
  }
}

// Next answers 405 without headers when a method is missing: these give the
// same answer with `no-store` (any answer of the route is never cached).
const notAllowed = () =>
  new NextResponse(null, {
    status: 405,
    headers: { ...NO_STORE, Allow: "POST" },
  });
export const GET = notAllowed;
export const PUT = notAllowed;
export const PATCH = notAllowed;
export const DELETE = notAllowed;

export async function POST(request: NextRequest) {
  const expected = getStorageCleanupSecret();
  if (!expected) {
    return new NextResponse(null, { status: 503, headers: NO_STORE });
  }
  const given = /^Bearer (.+)$/.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (!given || !secretsMatch(given, expected)) {
    return new NextResponse(null, { status: 401, headers: NO_STORE });
  }

  const deadline = Date.now() + BUDGET_MS;
  after(async () => {
    try {
      await removeOrphanFiles(deadline);
    } catch {
      // The next run (15 minutes later) tries again; nothing is described.
    }
  });
  return NextResponse.json(
    { ok: true, accepted: true },
    { status: 202, headers: NO_STORE },
  );
}
