import { plural } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";

/**
 * How long the links sent by mail last (password and address confirmation).
 * It must equal `otp_expiry` of Supabase (`supabase/config.toml`, 3600 s):
 * the expired-link pages say it out loud, so the two values change together.
 */
export const AUTH_LINK_LIFETIME_SECONDS = 3600;

/** «un'ora», «2 ore», «30 minuti»: the lifetime in words, for `{durata}`. */
export function linkLifetimeText(
  seconds: number = AUTH_LINK_LIFETIME_SECONDS,
): string {
  const { hours, minutes } = it.systemPages.lifetime;
  if (seconds >= 3600) return plural(hours, Math.round(seconds / 3600));
  return plural(minutes, Math.max(1, Math.round(seconds / 60)));
}
