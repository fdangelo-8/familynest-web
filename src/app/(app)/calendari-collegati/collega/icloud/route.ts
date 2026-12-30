import { after, NextResponse, type NextRequest } from "next/server";
import {
  isAppleEmail,
  normalizeAppPassword,
} from "@/lib/calendar-sync/app-password";
import { encryptCredentials } from "@/lib/calendar-sync/crypto";
import { LINK_DESTINATIONS } from "@/lib/calendar-sync/oauth";
import {
  isProviderConfigured,
  providerForNewLink,
} from "@/lib/calendar-sync/providers";
import { refreshCalendarList, syncAccount } from "@/lib/calendar-sync/sync";
import {
  ProviderTemporaryError,
  type PasswordCalendarProvider,
} from "@/lib/calendar-sync/types";
import { formatTime } from "@/lib/datetime";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/*
 * «Collega iCloud» (#36 §3): there is no consent page at Apple, so the mail
 * and the app password arrive here, in the JSON body of a POST.
 *
 * Order of the checks: origin, size (2 KB, before anything is read), JSON,
 * session, format, configuration, limit of the attempts, Apple.
 *
 * - a body that is not JSON (the form sent before the page is ready: its
 *   fields have no `name`, so it is empty) gets a 303 back to the page, and
 *   nothing is asked to Apple;
 * - the user is always the one of the verified session, the attempt id is
 *   always the one `begin_icloud_link_attempt` gave;
 * - only «Apple did not answer» (`ProviderTemporaryError`) does not count for
 *   the limit: every other failure of the check is a refusal (#1228).
 *
 * No mail and no password goes into an answer, an address, a cookie, a log or
 * an error. Every answer is `no-store`.
 */

export const maxDuration = 60;

const MAX_BODY_BYTES = 2 * 1024;

const HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};

type Admin = ReturnType<typeof createAdminClient>;

function answer(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: HEADERS });
}

function empty(status: number) {
  return new NextResponse(null, { status, headers: HEADERS });
}

/** The text of the body, or null when it is bigger than the limit. */
async function readBody(request: NextRequest): Promise<string | null> {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/** The fields of a JSON object, or null when the body is not one. */
function parseJson(
  request: NextRequest,
  text: string,
): { email?: unknown; password?: unknown } | null {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? value : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return empty(403);

  try {
    const text = await readBody(request);
    if (text === null) return empty(413);

    const body = parseJson(request, text);
    if (!body) {
      const destination =
        request.nextUrl.searchParams.get("destination") === "onboarding"
          ? "onboarding"
          : "page";
      return NextResponse.redirect(
        new URL(LINK_DESTINATIONS[destination], request.nextUrl.origin),
        { status: 303, headers: HEADERS },
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return answer({ outcome: "signed_out" }, 401);
    const userId = data.user.id;

    const email = isAppleEmail(body.email);
    const password = normalizeAppPassword(body.password);
    if (!email || !password) {
      const fields = [
        ...(email ? [] : ["email"]),
        ...(password ? [] : ["password"]),
      ];
      return answer({ outcome: "invalid", fields }, 422);
    }

    if (!isProviderConfigured("icloud")) {
      return answer({ outcome: "not_configured" });
    }
    return await link(userId, email, password);
  } catch {
    // Fixed answer: an error could carry what was typed.
    return answer({ outcome: "error" }, 500);
  }
}

async function link(userId: string, email: string, password: string) {
  const admin = createAdminClient();
  const { data: attempts, error: beginError } = await admin.rpc(
    "begin_icloud_link_attempt",
    { p_user_id: userId },
  );
  const attempt = attempts?.[0];
  if (beginError || !attempt) return answer({ outcome: "error" }, 500);
  if (!attempt.allowed) {
    return answer({
      outcome: "too_many",
      retryAt: formatTime(attempt.retry_after),
    });
  }
  // A row left behind goes away by itself after 15 minutes (until then it
  // counts for the limit): the answer stays the same, the log gets a fixed
  // message and the code, never a value.
  const end = async (outcome: "refused" | "unavailable" | "linked") => {
    const { error } = await admin.rpc("end_icloud_link_attempt", {
      p_user_id: userId,
      p_attempt_id: attempt.attempt_id,
      p_outcome: outcome,
    });
    if (error) {
      console.error("icloud-link: attempt not ended", error.code);
    }
  };

  let selected: { provider: PasswordCalendarProvider; isFake: boolean };
  try {
    selected = providerForNewLink("icloud");
  } catch {
    // Apple has not been asked: the attempt does not count.
    await end("unavailable");
    return answer({ outcome: "error" }, 500);
  }
  const { provider, isFake } = selected;
  let verified: Awaited<ReturnType<typeof provider.verifyCredentials>>;
  try {
    verified = await provider.verifyCredentials(email, password, { userId });
  } catch (failure) {
    const unavailable = failure instanceof ProviderTemporaryError;
    await end(unavailable ? "unavailable" : "refused");
    return answer({ outcome: unavailable ? "unavailable" : "refused" });
  }

  // From here Apple has accepted: whatever fails, the attempt does not count.
  let accountId: string;
  let outcome: "linked" | "relinked" | "already_linked";
  try {
    const needsReconnect = await accountNeedsReconnect(
      admin,
      userId,
      verified.account.id,
    );
    const { data: saved, error: saveError } = await admin.rpc(
      "save_calendar_account",
      {
        p_user_id: userId,
        p_provider: "icloud",
        p_provider_account_id: verified.account.id,
        p_email: verified.account.email,
        p_credentials_ciphertext: encryptCredentials(verified.credential),
        p_is_fake: isFake,
      },
    );
    if (saveError || !saved?.[0]) {
      await end("unavailable");
      // FN008: the adult has 5 accounts already.
      return saveError?.code === "FN008"
        ? answer({ outcome: "limit" })
        : answer({ outcome: "error" }, 500);
    }
    accountId = saved[0].account_id;
    outcome = saved[0].is_new
      ? "linked"
      : needsReconnect
        ? "relinked"
        : "already_linked";
  } catch {
    await end("unavailable");
    return answer({ outcome: "error" }, 500);
  }
  await end("linked");

  // The calendars are there when the page opens; the events come right after.
  try {
    const session = await provider.openSession(verified.credential);
    await refreshCalendarList(admin, accountId, session);
  } catch {
    // The account is saved; the next synchronisation reads the calendars.
  }
  after(async () => {
    try {
      await syncAccount(createAdminClient(), accountId);
    } catch {
      // The scheduled job tries again.
    }
  });

  return answer({ outcome, accountId });
}

/**
 * Whether the account was waiting to be linked again (the save puts it back to
 * «active», so it must be read first). Any doubt counts as «no».
 */
async function accountNeedsReconnect(
  admin: Admin,
  userId: string,
  providerAccountId: string,
): Promise<boolean> {
  const { data: member } = await admin
    .from("household_members")
    .select("id")
    .eq("user_id", userId)
    .eq("kind", "adult")
    .maybeSingle();
  if (!member) return false;
  const { data: account } = await admin
    .from("calendar_accounts")
    .select("status")
    .eq("member_id", member.id)
    .eq("provider", "icloud")
    .eq("provider_account_id", providerAccountId)
    .maybeSingle();
  return account?.status === "reconnect";
}

/* POST only; the other methods say so, never cached too. */
function notAllowed() {
  return new NextResponse(null, {
    status: 405,
    headers: { ...HEADERS, Allow: "POST" },
  });
}

export {
  notAllowed as GET,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
  notAllowed as OPTIONS,
};
