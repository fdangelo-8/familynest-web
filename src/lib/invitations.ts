/**
 * Everything about the invitation link that more than one page needs (#14,
 * #16, #18). No "use client" and no "server-only": the pure functions are
 * used on both sides. The token is a credential: it travels only in the first
 * address of the link and then in an HttpOnly cookie, never in `next`, logs or
 * data sent to the browser.
 */

/**
 * Whether an invitation can be sent by mail from the app. Off until the mail
 * service is ready (F9 #509 and B4 #563): a later PR turns it on. A fixed
 * value on purpose: it never depends on the environment, a cookie, the
 * address or the database. While it is `false` the invitation form has no
 * «La sua mail» field and the sharing sheet has no «Mail» row (#618, A13).
 */
export const INVITE_MAIL_AVAILABLE = false;

/** Name of the cookie that carries the token between the link and «Continua». */
export const INVITE_COOKIE_NAME = "familynest_invito";

/** How long the cookie lives at most (it expires earlier with the invitation). */
export const INVITE_COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60;

/** Where the invited person goes after «Continua»: the calendar step of the onboarding (#299). */
export const AFTER_INVITE_PATH = "/onboarding/calendario";

/** Welcome page and colour page of the invited person. */
export const INVITE_WELCOME_PATH = "/invito";
export const INVITE_COLOR_PATH = "/invito/colore";

/** Where an invitation that cannot be used leads: the page «Link scaduto» of A23 (#555, C1 · #879). */
export const INVITE_ENDED_PATH = "/accesso/link-scaduto?tipo=invito";

const TOKEN_FORMAT = /^[0-9a-f]{64}$/;

/** A token is 64 lowercase hexadecimal characters, the format the database accepts (#417). Anything else is never sent to the database. */
export function isValidInviteToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_FORMAT.test(value);
}

/** The part of a cookie store (`cookies()` or `request.cookies`) this file reads. */
export type CookieReader = {
  get(name: string): { value: string } | undefined;
};

/** Token in the invitation cookie, or `null` if missing or malformed. */
export function readInviteToken(cookies: CookieReader): string | null {
  const value = cookies.get(INVITE_COOKIE_NAME)?.value;
  return isValidInviteToken(value) ? value : null;
}

export type InviteCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  /** Seconds, always between 1 and `INVITE_COOKIE_MAX_AGE_SECONDS`. */
  maxAge: number;
};

/**
 * Options to set the cookie: HttpOnly, SameSite=Lax, Path=/, Secure on https,
 * `maxAge` between 1 and 86400 seconds: 24 hours, or less if the invitation
 * expires sooner. An invitation already expired (or expiring within the
 * second) returns `null`: no cookie is set, never one with a zero or negative
 * duration.
 */
export function inviteCookieOptions(
  origin: string,
  invitationExpiresAt?: Date | string | null,
  now: Date = new Date(),
): InviteCookieOptions | null {
  let maxAge = INVITE_COOKIE_MAX_AGE_SECONDS;
  if (invitationExpiresAt) {
    const invitation = new Date(invitationExpiresAt).getTime();
    if (!Number.isNaN(invitation)) {
      maxAge = Math.min(
        maxAge,
        Math.floor((invitation - now.getTime()) / 1000),
      );
    }
  }
  if (maxAge < 1) return null;
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: origin.startsWith("https:"),
    maxAge,
  };
}

/**
 * Options of the cookie for an invitation that has expired: it stays 24 hours
 * from now, whatever the date of the invitation (not tied to its expiry), so
 * the page «Link scaduto» can name whoever invited and offer «Chiedi un link
 * nuovo» (#555, C1 · #879).
 */
export function expiredInviteCookieOptions(
  origin: string,
): InviteCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: origin.startsWith("https:"),
    maxAge: INVITE_COOKIE_MAX_AGE_SECONDS,
  };
}

export type ClearInviteCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  expires: Date;
};

/** Options to delete the cookie: a past expiry and the same path, no `maxAge` (a `maxAge` of 0 leaves an empty cookie, LEZIONI). */
export function clearInviteCookieOptions(
  origin: string,
): ClearInviteCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: origin.startsWith("https:"),
    expires: new Date(0),
  };
}

/** The link to share: `<origin>/invito/<token>`. */
export function buildInviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}${INVITE_WELCOME_PATH}/${token}`;
}
