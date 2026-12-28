// Cookie written when the link of the address confirmation is used (#553
// CA-S14b): whoever controls the mailbox chooses the password, then sees name
// and consents again, before going into the app. `resolveDestination` reads it.
// HttpOnly, one hour, no personal data: the value only says which of the two
// steps is next. Pure helpers, like `recovery-cookie.ts`.

export const AFTER_CONFIRM_COOKIE_NAME = "familynest_dopo_conferma";
export const AFTER_CONFIRM_MAX_AGE_SECONDS = 60 * 60;

/** The password still has to be chosen. */
export const AFTER_CONFIRM_PASSWORD = "1";
/** The password is saved: name and consents are next. */
export const AFTER_CONFIRM_CONSENTS = "2";

export type AfterConfirmStep = "password" | "consents";

/** The step the cookie asks for, or null for no cookie or any other value. */
export function afterConfirmStep(value: unknown): AfterConfirmStep | null {
  if (value === AFTER_CONFIRM_PASSWORD) return "password";
  if (value === AFTER_CONFIRM_CONSENTS) return "consents";
  return null;
}

export function afterConfirmCookieOptions(origin: string) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    path: "/" as const,
    secure: origin.startsWith("https:"),
    maxAge: AFTER_CONFIRM_MAX_AGE_SECONDS,
  };
}

/** Deletion: a past `expires` and no `maxAge` (LEZIONI). */
export function clearAfterConfirmCookieOptions(origin: string) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    path: "/" as const,
    secure: origin.startsWith("https:"),
    expires: new Date(0),
  };
}
