import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import {
  AFTER_CONFIRM_COOKIE_NAME,
  AFTER_CONFIRM_PASSWORD,
  afterConfirmCookieOptions,
  clearAfterConfirmCookieOptions,
} from "@/lib/auth/after-confirm";
import { resolveDestination } from "@/lib/auth/destination";
import {
  LINK_ADDRESS_COOKIE_NAME,
  clearLinkAddressCookie,
} from "@/lib/auth/link-address-cookie";
import {
  RECOVERY_COOKIE_NAME,
  RECOVERY_PATH,
  clearRecoveryCookieOptions,
  newRecoveryCookieValue,
  recoveryCookieOptions,
} from "@/lib/auth/recovery-cookie";
import { safeNextPath } from "@/lib/auth/safe-next";
import { cookieOptionsFor, isSharedDevice } from "@/lib/auth/shared-device";
import { INVITE_WELCOME_PATH, readInviteToken } from "@/lib/invitations";
import { createClient } from "@/lib/supabase/server";

// Return from Apple and Google, and from the mail links of Supabase's default
// templates (#327, PKCE: the link comes back with `?code=`). Server only, no
// interface. Never log `code` or any token.
const CONFIRMED_PATH = "/accesso/mail-confermata";
const CANCELLED_ERRORS = ["access_denied", "user_cancelled_authorize"];

/** `?tipo=` of the mail links: confirmation of the address or recovery. */
type MailKind = "conferma" | "password";

function mailKindOf(value: string | null): MailKind | null {
  return value === "conferma" || value === "password" ? value : null;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const mailKind = mailKindOf(searchParams.get("tipo"));
  const providerParam = searchParams.get("provider");
  const provider =
    providerParam === "google" || providerParam === "apple"
      ? providerParam
      : null;

  // No session: back to /accesso with a generic error (never technical details).
  // With the invitation cookie the person is on the invitation: back to /invito,
  // which shows the same notice (the token never goes in the address).
  // A mail link that does not work (invalid, expired, opened in another
  // browser: the PKCE code belongs to the browser that asked) goes to «link
  // scaduto», where «Rimanda» is.
  const failure = (cancelled: boolean) => {
    if (mailKind) {
      const expired = new URL("/accesso/link-scaduto", origin);
      expired.searchParams.set("tipo", mailKind);
      return NextResponse.redirect(expired, 303);
    }
    const url = new URL(
      readInviteToken(request.cookies) ? INVITE_WELCOME_PATH : "/accesso",
      origin,
    );
    url.searchParams.set("errore", provider ?? "accesso");
    if (cancelled && provider) url.searchParams.set("annullato", "1");
    return NextResponse.redirect(url, 303);
  };

  const providerError = searchParams.get("error");
  const code = searchParams.get("code");
  if (providerError || !code) {
    return failure(
      providerError !== null && CANCELLED_ERRORS.includes(providerError),
    );
  }

  // The person is in: the address remembered for a new link goes (#556).
  const signedIn = (response: NextResponse) => {
    if (request.cookies.has(LINK_ADDRESS_COOKIE_NAME)) {
      clearLinkAddressCookie(response, request.nextUrl.origin);
    }
    return response;
  };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return failure(false);

    if (mailKind === "password") {
      // `tipo` is chosen by whoever opens the link: the recovery is decided by
      // the exchange itself (the verifier saved by resetPasswordForEmail).
      // (The SDK returns it at runtime but its types do not declare it.)
      const { redirectType } = data as { redirectType?: string | null };
      if (redirectType !== "recovery") return failure(false);
      // Always the new-password page: `next` is ignored. The cookie tells the
      // page that this session comes from a recovery link.
      const response = NextResponse.redirect(
        new URL(RECOVERY_PATH, origin),
        303,
      );
      response.cookies.set(
        RECOVERY_COOKIE_NAME,
        newRecoveryCookieValue(),
        cookieOptionsFor(
          recoveryCookieOptions(origin),
          isSharedDevice(request.cookies),
        ),
      );
      return signedIn(response);
    }

    // The default mail link of a confirmation (#419): «Mail confermata» says
    // with which account the person is in, and «Continua» goes on. Neither
    // `code` nor `tipo` stay in the address.
    let destination: string;
    if (mailKind === "conferma") {
      const confirmed = new URL(CONFIRMED_PATH, origin);
      const safeNext = safeNextPath(searchParams.get("next"));
      if (safeNext) confirmed.searchParams.set("next", safeNext);
      destination = `${confirmed.pathname}${confirmed.search}`;
    } else {
      // A sign-in with a provider never inherits the step of a confirmation.
      (await cookies()).set(
        AFTER_CONFIRM_COOKIE_NAME,
        "",
        clearAfterConfirmCookieOptions(origin),
      );
      destination = await resolveDestination(
        supabase,
        searchParams.get("next"),
        { checkConsents: true },
      );
    }
    const response = NextResponse.redirect(new URL(destination, origin), 303);
    if (mailKind === "conferma") {
      response.cookies.set(
        AFTER_CONFIRM_COOKIE_NAME,
        AFTER_CONFIRM_PASSWORD,
        cookieOptionsFor(
          afterConfirmCookieOptions(origin),
          isSharedDevice(request.cookies),
        ),
      );
    }
    // A confirmation must not leave an open recovery behind.
    if (mailKind === "conferma" && request.cookies.has(RECOVERY_COOKIE_NAME)) {
      response.cookies.set(
        RECOVERY_COOKIE_NAME,
        "",
        clearRecoveryCookieOptions(origin),
      );
    }
    return signedIn(response);
  } catch {
    return failure(false);
  }
}
