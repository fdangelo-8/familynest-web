/**
 * Everything this browser keeps for the person who is signed in (LEZIONI:
 * «Dati locali cancellati solo da "Esci" del profilo»): recent searches, the
 * lens of the session, the copy of the news, the view chosen in Casa, the mail
 * carried from the sign-in page to the sign-up page, the text handed to
 * «Aggiungi» and the database of the phone (#691: copy of Oggi and queue).
 * One function, called on every way out (the sign-out forms, the deletion of
 * the account, an accepted invitation, a lost session) and on the sign-in page,
 * where nobody is signed in. Never throws.
 *
 * `fn-accesso-entrata` is not here on purpose (#553 C7): it only says that the
 * entrance of the sign-in page was already shown on this device, it holds `"1"`
 * and no personal data, and it must survive every exit.
 *
 * The shared-phone mark (cookie `fn-telefono-condiviso`) is not removed here:
 * the server deletes it when the session ends, and some callers run while the
 * session it protects is still open.
 */

import { dropAddText } from "@/lib/add-text-handoff";
import {
  isSharedDevice,
  writeSharedDeviceChoice,
} from "@/lib/auth/shared-device";
import { clearCasaView } from "@/lib/casa-view";
import { deleteDeviceDatabase } from "@/lib/device-store";
import { isInstalledApp } from "@/lib/installed-app";
import { clearLens } from "@/lib/lens";
import { clearNewsCache } from "@/lib/news-cache";
import { forgetQueueIdentity } from "@/lib/offline-identity";
import { clearAllRecentSearches } from "@/lib/recent-searches";

/** `sessionStorage`: the mail typed in the sign-in page, carried to the sign-up page. */
export const ACCESS_MAIL_KEY = "fn-accesso-mail";

let clearedAt = 0;

/** When this page last cleared the device: what was read before it is stale. */
export function deviceClearedAt(): number {
  return clearedAt;
}

/**
 * True only in the installed app (or the native shell) of a phone that was not
 * declared shared at sign-in. When false nothing of the family stays on the
 * device: no copy of Oggi, no queue.
 */
export function canKeepLocalCopy(): boolean {
  return isInstalledApp() && !isSharedDevice();
}

/**
 * «Questo telefono non è solo mio»: the mark of the sign-in page (#553). Turning
 * it on also removes what the device already keeps.
 */
export function markSharedDevice(on: boolean): void {
  writeSharedDeviceChoice(on);
  if (on) void deleteDeviceDatabase();
}

const forgetters = new Set<() => void>();

/**
 * For what a module keeps in memory about the person (#1192): `forget` runs on
 * every clearing. A registry, so that this file does not import its users.
 * Returns how to leave it, for what lives as long as a component.
 */
export function onDeviceCleared(forget: () => void): () => void {
  forgetters.add(forget);
  return () => {
    forgetters.delete(forget);
  };
}

/**
 * Removes everything at once. The storage of the browser and what is kept in
 * memory are cleared before the function returns; the promise resolves when the
 * database is gone too.
 */
export function clearDeviceData(): Promise<void> {
  clearedAt = Date.now();
  for (const forget of forgetters) forget();
  clearAllRecentSearches();
  clearLens();
  clearNewsCache();
  clearCasaView();
  dropAddText();
  forgetQueueIdentity();
  try {
    window.sessionStorage.removeItem(ACCESS_MAIL_KEY);
  } catch {
    // No storage (private mode, server): nothing to clear.
  }
  return deleteDeviceDatabase();
}
