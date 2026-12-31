/*
 * Comparison of the bearer secrets of the routes. In a file of its own, with no
 * `server-only` marker and no environment, so the logic that uses it can be
 * tested in Node. `calendar-sync/crypto.ts` exports it too.
 */
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compares two secrets in constant time: both are hashed first, so the length
 * of the secret does not show in the time either.
 */
export function secretsMatch(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}
