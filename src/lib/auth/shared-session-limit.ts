// Time limit of the session on a shared phone (#553 S10, CA-54): 12 hours from
// the sign-in written in the verified token (`amr`), not from a cookie. It only
// applies with `fn-telefono-condiviso=1`. Pure, so tests give the instants.

export const SHARED_SESSION_MAX_MS = 12 * 60 * 60 * 1000;

/** Route that ends an expired session and goes to the sign-in page. */
export const SHARED_SESSION_EXPIRED_PATH = "/auth/scaduta";

/**
 * True when the most recent entry of `amr` is more than 12 hours old. Without
 * a readable entry the session counts as expired.
 */
export function isSharedSessionExpired(amr: unknown, nowMs: number): boolean {
  if (!Array.isArray(amr)) return true;
  let latest: number | null = null;
  for (const entry of amr) {
    const timestamp = (entry as { timestamp?: unknown } | null)?.timestamp;
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) continue;
    if (latest === null || timestamp > latest) latest = timestamp;
  }
  if (latest === null) return true;
  return nowMs - latest * 1000 > SHARED_SESSION_MAX_MS;
}
