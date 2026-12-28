import type { AuthError } from "@supabase/supabase-js";
import { checkPassword } from "@/lib/auth/password";
import { it } from "@/lib/i18n/messages/it";
import { buildAuthCallbackLink } from "@/lib/origin";

// Checks shared by the mail and password screens (#327, #553).

const MAX_EMAIL_LENGTH = 254;
const t = it.accessoA20;

/** Trimmed address in, error text out (null = valid). */
export function validateEmail(value: string, emptyText: string): string | null {
  if (!value) return emptyText;
  const invalid = t.mailInvalid;
  if (value.length > MAX_EMAIL_LENGTH) return invalid;
  if (/\s/.test(value)) return invalid;
  const parts = value.split("@");
  if (parts.length !== 2) return invalid;
  const [local, domain] = parts as [string, string];
  if (local.length < 1) return invalid;
  if (domain.indexOf(".") < 1 || domain.endsWith(".")) return invalid;
  return null;
}

/** New password, exactly as typed (never trimmed): error text, or null. */
export function validateNewPassword(
  value: string,
  emptyText: string,
): string | null {
  switch (checkPassword(value)) {
    case "empty":
      return emptyText;
    case "short":
      return t.passwordShort;
    case "long":
      return t.passwordLong;
    case "ok":
      return null;
  }
}

/** Supabase says "too many requests": 429, or one of its rate-limit codes. */
export function isRateLimit(error: AuthError): boolean {
  return (
    error.status === 429 ||
    error.code === "over_email_send_rate_limit" ||
    error.code === "over_request_rate_limit"
  );
}

/** The address a mail link goes back to (#327, PKCE): `<origin>/auth/callback?tipo=…`. */
export function callbackUrl(kind: "conferma" | "password"): string {
  return buildAuthCallbackLink(window.location.origin, kind);
}

/** Puts the focus on a control after the next paint (it may be re-rendering). */
export function focusById(id: string): void {
  window.requestAnimationFrame(() => document.getElementById(id)?.focus());
}

/** True for the two halves of the computer: 900 px wide and 600 high (D8). */
export function isComputerShape(): boolean {
  return window.matchMedia("(min-width: 900px) and (min-height: 600px)")
    .matches;
}
