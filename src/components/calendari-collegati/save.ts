import { createClient } from "@/lib/supabase/client";

/*
 * Writes of «Calendari collegati» (#545), made from the browser with the
 * adult's own session: the database rules (RLS and the column grants) decide
 * what can change, and each filter is the id of the row. Linked calendars are
 * read only: the app never writes a direction nor asks to send events.
 * Credentials never come here: the columns that hold them cannot be read with
 * this session.
 *
 * A write that touched no row counts as not saved (for example refused by the
 * rules), like in «Il tuo profilo».
 */

export type Saved = { ok: boolean };

const FAILED: Saved = { ok: false };
const DONE: Saved = { ok: true };

/** One calendar switched on or off. Its effects on the events are triggers. */
export async function setCalendarEnabled(
  calendarId: string,
  enabled: boolean,
): Promise<Saved> {
  try {
    const { error, count } = await createClient()
      .from("external_calendars")
      .update({ is_enabled: enabled }, { count: "exact" })
      .eq("id", calendarId);
    return error || count === 0 ? FAILED : DONE;
  } catch {
    return FAILED;
  }
}

/** «Come si vede «Lavoro»»: what the others see of this calendar. */
export async function setCalendarVisibility(
  calendarId: string,
  visibility: "busy" | "household",
): Promise<Saved> {
  try {
    const { error, count } = await createClient()
      .from("external_calendars")
      .update({ visibility }, { count: "exact" })
      .eq("id", calendarId);
    return error || count === 0 ? FAILED : DONE;
  } catch {
    return FAILED;
  }
}

/**
 * «Scollega»: deletes the account. Calendars and imported events go with it,
 * the credentials go to the revocation queue (triggers of the database).
 */
export async function disconnectAccount(accountId: string): Promise<Saved> {
  try {
    const { error, count } = await createClient()
      .from("calendar_accounts")
      .delete({ count: "exact" })
      .eq("id", accountId);
    return error || count === 0 ? FAILED : DONE;
  } catch {
    return FAILED;
  }
}

/**
 * Asks the server to synchronise one account of the adult (`accountId`) or the
 * accounts that are out of date. Resolves when the work is finished.
 */
export async function requestSync(accountId?: string): Promise<void> {
  try {
    await fetch("/calendari-collegati/sincronizza", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(accountId ? { accountId } : {}),
    });
  } catch {
    // The scheduled job tries again.
  }
}
