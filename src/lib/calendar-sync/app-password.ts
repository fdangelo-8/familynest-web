/*
 * What the person types to link iCloud (#36 §3), cleaned the same way in the
 * browser and on the server. No "server-only", no environment: both sides
 * import it. Nothing here logs or throws: a bad value is just `null`.
 */

// Far beyond any real value: a longer input is refused without being worked on.
const MAX_RAW_LENGTH = 200;
const MAX_EMAIL_LENGTH = 254;

/**
 * The app password in its canonical form `xxxx-xxxx-xxxx-xxxx`, or null.
 * Spaces and hyphens are dropped and the letters lower cased; exactly 16
 * letters `a-z` must remain.
 */
export function normalizeAppPassword(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > MAX_RAW_LENGTH) return null;
  const letters = raw.replace(/[\s-]/g, "").toLowerCase();
  if (!/^[a-z]{16}$/.test(letters)) return null;
  return [0, 4, 8, 12].map((at) => letters.slice(at, at + 4)).join("-");
}

/**
 * The trimmed mail of an Apple account, or null: 3 to 254 characters, one `@`
 * that is not the first, a dot after it, no spaces. A colon is refused too
 * (it would end the user name of the Basic authentication).
 */
export function isAppleEmail(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > MAX_RAW_LENGTH * 2) return null;
  const email = raw.trim();
  if (email.length < 3 || email.length > MAX_EMAIL_LENGTH) return null;
  if (/[\s:\p{Cc}]/u.test(email)) return null;
  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return null;
  if (email.indexOf(".", at + 1) === -1) return null;
  return email;
}
