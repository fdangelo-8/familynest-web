import { safeNextPath } from "./safe-next";

/** Page where someone who has not given the two required consents goes. */
export const CONSENTS_PATH = "/accesso/consensi";

/**
 * The address of the consents page, with the `next` the person was going to.
 * Only `resolveDestination` calls it (#553 CA-S1): `safeNextPath` refuses
 * `/accesso/consensi` as a `next` coming from outside, so this is the one place
 * that makes this address. `next` is checked again here and left out when it is
 * not a safe path.
 */
export function consentsPath(next?: string | null): string {
  const safe = safeNextPath(next);
  if (!safe) return CONSENTS_PATH;
  return `${CONSENTS_PATH}?next=${encodeURIComponent(safe)}`;
}

/**
 * True only when the rows of `get_my_consents()` say the two required ones are
 * not given. No rows or a missing flag are «unknown», not «missing»: the caller
 * goes on as before and the check is made again at the next sign-in (R§9).
 */
export function requiredConsentsMissing(
  rows: ReadonlyArray<{ required_ok: boolean }> | null | undefined,
): boolean {
  const first = rows?.[0];
  if (!first) return false;
  return first.required_ok === false;
}
