import { messages } from "@/lib/brand";
import type { LinkResult } from "@/lib/calendar-sync/oauth";
import type { OAuthProviderId, ProviderId } from "@/lib/calendar-sync/types";
import type { IconName } from "@/components/ui/Icon/Icon";

/*
 * What «Calendari collegati» (A12, #545) shows, already shaped by the server:
 * texts that depend on the clock («aggiornato 3 minuti fa», «ieri alle 14:20»)
 * are written there, so the browser never has to guess the time zone.
 *
 * Nothing here is a credential, a token or an id of the provider: only the ids
 * of FamilyNest's own rows (the adult's own accounts and calendars), the mail
 * of the adult's own account and the names of the calendars. Of the other
 * adults only the first name and the calendars of `household_member_calendars()`.
 */

export type ProviderKey = ProviderId;
export type Visibility = "private" | "busy" | "household";
export type AccountStatus = "active" | "reconnect" | "temporary_error";

/** A calendar of an account of the adult who is looking. */
export type CalendarItem = {
  id: string;
  name: string;
  isPrimary: boolean;
  isEnabled: boolean;
  visibility: Visibility;
  /** «dalle 13:10»: since when this calendar cannot be read, or null */
  failingSince: string | null;
};

/** One row of the list «Collegati». */
export type AccountRow = {
  id: string;
  provider: ProviderKey;
  /** «Google di Laura» */
  title: string;
  /** «2 calendari · aggiornato 3 minuti fa», or what is wrong */
  line: string;
  status: AccountStatus;
  /** The sentence of the notice on top (only with `reconnect`) */
  reconnectText: string | null;
  /** Only iCloud waiting to be linked again: «Ricollega» writes the mail */
  reconnectEmail?: string;
};

/** The page of one account. */
export type AccountDetail = {
  id: string;
  provider: ProviderKey;
  title: string;
  email: string;
  /** «aggiornato 3 minuti fa» */
  updated: string;
  /** No synchronisation has finished yet: one is asked when the page opens */
  neverSynced: boolean;
  reconnectText: string | null;
  calendars: CalendarItem[];
};

/** What `parseLinkResult` gives: only the services with a consent page. */
export type LinkNotice = { provider: OAuthProviderId; result: LinkResult };

/** Name of the brand («Google», «Outlook», «iCloud»). */
export const PROVIDER_NAME: Record<ProviderKey, string> = {
  google: "Google",
  outlook: "Outlook",
  icloud: "iCloud",
};

export const PROVIDER_ICON: Record<ProviderKey, IconName> = {
  google: "google",
  outlook: "outlook",
  icloud: "icloud",
};

/** Who asks for the password («Continua su Microsoft»). */
export const PROVIDER_COMPANY: Record<OAuthProviderId, string> = {
  google: "Google",
  outlook: "Microsoft",
};

const texts = messages.calendariCollegati;

/** Name of the service in a row «Collega» and in its sheet. */
export const PROVIDER_SERVICE: Record<ProviderKey, string> = {
  google: texts.googleService,
  outlook: texts.outlookService,
  icloud: texts.icloud.service,
};

export const PROVIDER_LINE: Record<ProviderKey, string> = {
  google: texts.googleLine,
  outlook: texts.outlookLine,
  icloud: texts.icloud.line,
};

/** Order of the services in every list. */
export const PROVIDERS: readonly ProviderKey[] = [
  "google",
  "outlook",
  "icloud",
];

const COLLATOR = new Intl.Collator("it", { sensitivity: "base" });

/**
 * Order of the rows of an account (#34 §3): the main calendar, then the ones
 * switched on, then the ones switched off; inside each group alphabetical.
 */
export function sortCalendars<T extends CalendarItem>(items: T[]): T[] {
  const group = (c: CalendarItem) => (c.isPrimary ? 0 : c.isEnabled ? 1 : 2);
  return [...items].sort(
    (a, b) =>
      group(a) - group(b) ||
      COLLATOR.compare(a.name, b.name) ||
      a.id.localeCompare(b.id),
  );
}

/** Keeps the order of the rows the adult is looking at when new data arrives. */
export function keepOrder(
  previous: readonly CalendarItem[],
  next: readonly CalendarItem[],
): CalendarItem[] {
  const rank = new Map(previous.map((c, index) => [c.id, index]));
  const kept = next
    .filter((c) => rank.has(c.id))
    .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  return [...kept, ...next.filter((c) => !rank.has(c.id))];
}

/** «Mario», «Mario e Anna», «Mario, Anna e Luca». */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}
