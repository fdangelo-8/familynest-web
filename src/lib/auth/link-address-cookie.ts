import type { NextResponse } from "next/server";

// Cookie that remembers the address a mail link was asked for (password or
// confirmation), so the «link scaduto» page can send a new one with one tap
// without the address ever travelling in a URL (#556 §4.3, #868).
// Pure helpers (no server-only import), like `recovery-cookie.ts`.
// A personal datum: HttpOnly, 24 hours, no reference to the person in the
// name, deleted when the new link leaves, on sign-in and on every sign-out.
// No product name in it (the brand lives in `brand.ts` only).
export const LINK_ADDRESS_COOKIE_NAME = "link_indirizzo_richiesto";
export const LINK_ADDRESS_MAX_AGE_SECONDS = 60 * 60 * 24;

/** What the address was asked for: decides which mail the new link is. */
export type LinkAddressKind = "password" | "conferma";

export type LinkAddressCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  maxAge: number;
};

export type ClearLinkAddressCookieOptions = {
  httpOnly: true;
  sameSite: "lax";
  path: "/";
  secure: boolean;
  expires: Date;
};

/** HttpOnly, SameSite=Lax, Path=/, Secure on https, 24 hours. */
export function linkAddressCookieOptions(
  origin: string,
): LinkAddressCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: origin.startsWith("https:"),
    maxAge: LINK_ADDRESS_MAX_AGE_SECONDS,
  };
}

/** Deletion: a past `expires` and no `maxAge` (a `maxAge` of 0 leaves an empty cookie, LEZIONI). */
export function clearLinkAddressCookieOptions(
  origin: string,
): ClearLinkAddressCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: origin.startsWith("https:"),
    expires: new Date(0),
  };
}

/**
 * The cookie value: the kind and the address, joined by a colon. The address
 * can hold a colon only in the local part, so the kind is read up to the first.
 */
export function encodeLinkAddress(kind: LinkAddressKind, email: string) {
  return `${kind}:${encodeURIComponent(email)}`;
}

/** The kind and the address of a cookie value, or null for anything else. */
export function decodeLinkAddress(
  value: unknown,
): { kind: LinkAddressKind; email: string } | null {
  if (typeof value !== "string" || value.length > 400) return null;
  const separator = value.indexOf(":");
  if (separator < 0) return null;
  const kind = value.slice(0, separator);
  if (kind !== "password" && kind !== "conferma") return null;
  try {
    const email = decodeURIComponent(value.slice(separator + 1));
    return email.includes("@") ? { kind, email } : null;
  } catch {
    return null;
  }
}

/**
 * Puts on `response` the deletion of the cookie. The only place that does it:
 * `clearSessionCookies` calls it, so «Esci» and the deletion of the account
 * leave nothing behind (LEZIONI: «Dati locali cancellati solo da…»).
 */
export function clearLinkAddressCookie(
  response: NextResponse,
  origin: string,
): void {
  response.cookies.set(
    LINK_ADDRESS_COOKIE_NAME,
    "",
    clearLinkAddressCookieOptions(origin),
  );
}
