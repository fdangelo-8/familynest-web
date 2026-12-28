import type { NextRequest, NextResponse } from "next/server";
import { APPEARANCE_COOKIE } from "@/lib/appearance";
import {
  INVITE_COOKIE_NAME,
  clearInviteCookieOptions,
} from "@/lib/invitations";
import {
  LINK_RESULT_COOKIE,
  OAUTH_COOKIE,
  OAUTH_COOKIE_PATH,
  clearLinkResultOptions,
  linkCookieBaseOptions,
} from "@/lib/calendar-sync/link-cookie";
import {
  AFTER_CONFIRM_COOKIE_NAME,
  clearAfterConfirmCookieOptions,
} from "./after-confirm";
import { SHARED_DEVICE_COOKIE } from "./shared-device";
import { clearLinkAddressCookie } from "./link-address-cookie";
import {
  RECOVERY_COOKIE_NAME,
  clearRecoveryCookieOptions,
} from "./recovery-cookie";

/**
 * Deleting the session cookies of the browser, shared by `/auth/signout` and
 * the route that deletes the account (#38): one place, so both leave no cookie
 * behind (LEZIONI: a cookie is deleted with an `expires` in the past).
 */
const SESSION_COOKIE =
  /^sb-.+-auth-token(\.\d+)?$|^sb-.+-auth-token-code-verifier$/;

// `maxAge: 0` is dropped when the cookie is serialised, so a cookie is deleted
// with an `expires` in the past (same path as the session cookies).
export const DELETE_COOKIE_OPTIONS = {
  path: "/",
  maxAge: 0,
  expires: new Date(0),
} as const;

/** True for the name of a Supabase session cookie. */
export function isSessionCookie(name: string): boolean {
  return SESSION_COOKIE.test(name);
}

/** Puts on `response` the deletion of every session cookie of `request`. */
export function clearSessionCookies(
  request: NextRequest,
  response: NextResponse,
): void {
  for (const cookie of request.cookies.getAll()) {
    if (isSessionCookie(cookie.name)) {
      response.cookies.set(cookie.name, "", DELETE_COOKIE_OPTIONS);
    }
  }
  // The address remembered for «Mandami un link nuovo» (#556) leaves with the person.
  clearLinkAddressCookie(response, request.nextUrl.origin);
}

/**
 * Every cookie tied to the person that is not a session cookie (#883): the
 * pending invitation, the password recovery, the two of the calendar link.
 * On a shared device nothing of the person stays after «Esci». The invitation
 * link itself still works: opening it again sets the cookie again.
 * Complete list of what the sign-out deletes (with `clearSessionCookies` and
 * `clearAppearanceCookie`): `sb-*-auth-token*` and the code verifier, the
 * link address, the appearance, `familynest_invito`, `familynest_recupero`,
 * `familynest_dopo_conferma`, `fn-calendar-oauth`, `fn-calendar-link`.
 */
export function clearPersonCookies(
  response: NextResponse,
  origin: string,
): void {
  response.cookies.set(
    INVITE_COOKIE_NAME,
    "",
    clearInviteCookieOptions(origin),
  );
  response.cookies.set(
    RECOVERY_COOKIE_NAME,
    "",
    clearRecoveryCookieOptions(origin),
  );
  response.cookies.set(
    AFTER_CONFIRM_COOKIE_NAME,
    "",
    clearAfterConfirmCookieOptions(origin),
  );
  response.cookies.set(OAUTH_COOKIE, "", {
    ...linkCookieBaseOptions(origin),
    path: OAUTH_COOKIE_PATH,
    expires: new Date(0),
  });
  response.cookies.set(LINK_RESULT_COOKIE, "", clearLinkResultOptions(origin));
}

/**
 * `fn-telefono-condiviso` leaves with the session (#553 C2, CA-S7): the next
 * person on this browser does not inherit «Questo telefono non è solo mio».
 */
export function clearSharedDeviceCookie(response: NextResponse): void {
  response.cookies.set(SHARED_DEVICE_COOKIE, "", DELETE_COOKIE_OPTIONS);
}

/**
 * The look is a copy of the profile: it leaves with the person (#672). Called
 * next to `clearSessionCookies` by «Esci» and by the deletion of the account;
 * kept apart because it is not a session cookie.
 */
export function clearAppearanceCookie(response: NextResponse): void {
  response.cookies.set(APPEARANCE_COOKIE, "", DELETE_COOKIE_OPTIONS);
}
