/**
 * Address of the detail page of one occurrence of an event (#19, #165), alone
 * in its file: the page «Senza rete» uses it and must not bring in the Supabase
 * client of `household-events.ts` (#1008).
 */
import { toDayKey, type Instant } from "@/lib/datetime";

/**
 * `/impegni/<id>?giorno=<Rome day the occurrence starts>`. Every link to the
 * detail goes through here. Nothing else (title, names, place) is put in it.
 */
export function eventHref(id: string, startsAt: Instant): string {
  return `/impegni/${encodeURIComponent(id)}?giorno=${toDayKey(startsAt)}`;
}
