import { BRAND, pageTitle } from "@/lib/brand";
import { addDaysToDayKey, formatTime, toDayKey } from "@/lib/datetime";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { originForHost } from "@/lib/origin";

/**
 * Maintenance mode (A23 #556 §5, #868). The environment variable
 * `MAINTENANCE_UNTIL` (ISO 8601 with a time zone, set on Vercel) turns it on:
 * empty or missing is off. It is never written in the code. While on, every
 * request that goes through `src/proxy.ts` gets a 503 (see there); the
 * variable stays on until someone removes it, even after the hour.
 */

export const MAINTENANCE_PATH = "/manutenzione";
export const MAINTENANCE_ENV = "MAINTENANCE_UNTIL";
/** `Retry-After` never says less than a minute. */
const MIN_RETRY_SECONDS = 60;
/** `Retry-After` when the hour is missing, wrong or already past. */
const DEFAULT_RETRY_SECONDS = 3600;

export type MaintenanceState = {
  on: boolean;
  /** The hour work should end, when the variable holds a valid one. */
  until: Date | null;
};

/** The state for a raw value of the variable (never throws). */
export function readMaintenance(raw: string | undefined): MaintenanceState {
  const value = raw?.trim();
  if (!value) return { on: false, until: null };
  const until = new Date(value);
  return {
    on: true,
    until: Number.isNaN(until.getTime()) ? null : until,
  };
}

/**
 * Where the proxy may read `/manutenzione` from: the machine itself
 * (`localhost`, `127.0.0.1`) or one of the names Vercel gives this very
 * deployment. The name a request carries is written by whoever makes it, so
 * any other value gives `null` (the proxy then does not fetch anything). The
 * name arrives as a parameter (the proxy passes `request.nextUrl`'s host: the
 * header readers stay in `request-origin.ts`, which cannot run in the proxy
 * because it needs `next/headers`).
 */
export function maintenanceSelfOrigin(
  host: string,
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const name = host.replace(/:\d+$/, "").toLowerCase();
  if (name === "localhost" || name === "127.0.0.1") return originForHost(host);
  const own = [
    env.VERCEL_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .filter((value): value is string => !!value)
    .map((value) => value.toLowerCase());
  return own.includes(host.toLowerCase()) ? originForHost(host) : null;
}

/**
 * Plain HTML for the 503 when the proxy cannot read `/manutenzione` (an
 * address that is not its own). No style, no script, no data: only the words
 * of the page, written from `messages` (fixed texts, never from the request).
 */
export function maintenanceFallbackHtml(
  until: Date | null,
  now: Date = new Date(),
): string {
  const texts = it.systemPages.maintenance;
  const text = [
    t(texts.text, { app: BRAND.full }),
    maintenanceUntilText(until, now),
  ]
    .filter(Boolean)
    .join(" ");
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${pageTitle(texts.browserTitle)}</title></head><body><main><p>${texts.eyebrow}</p><h1>${texts.title}</h1><p>${text}</p></main></body></html>`;
}

/** Seconds for `Retry-After`: until the hour, at least 60. */
export function retryAfterSeconds(
  until: Date | null,
  now: Date = new Date(),
): number {
  if (!until || until.getTime() <= now.getTime()) return DEFAULT_RETRY_SECONDS;
  return Math.max(
    MIN_RETRY_SECONDS,
    Math.ceil((until.getTime() - now.getTime()) / 1000),
  );
}

/**
 * «Dovrebbe bastare fino alle 6:30.» when the hour is today (Rome) and ahead,
 * «… fino a domani alle 6:30.» when it is tomorrow, nothing when it is past
 * or further away.
 */
export function maintenanceUntilText(
  until: Date | null,
  now: Date = new Date(),
): string | null {
  if (!until || until.getTime() <= now.getTime()) return null;
  const today = toDayKey(now);
  const day = toDayKey(until);
  const params = { ora: formatTime(until) };
  if (day === today) return t(it.systemPages.maintenance.untilToday, params);
  if (day === addDaysToDayKey(today, 1)) {
    return t(it.systemPages.maintenance.untilTomorrow, params);
  }
  return null;
}
