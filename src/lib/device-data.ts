/**
 * Everything this browser keeps for the person who is signed in (LEZIONI:
 * «Dati locali cancellati solo da "Esci" del profilo»): recent searches, the
 * lens of the session, the copy of the news, the view chosen in Casa and the
 * mail carried from the sign-in page to the sign-up page. One function, called
 * on every way out (the sign-out forms, the deletion of the account) and on the
 * sign-in page, where nobody is signed in. Never throws.
 *
 * `fn-accesso-entrata` is not here on purpose (#553 C7): it only says that the
 * entrance of the sign-in page was already shown on this device, it holds `"1"`
 * and no personal data, and it must survive every exit.
 */

import { clearCasaView } from "@/lib/casa-view";
import { clearLens } from "@/lib/lens";
import { clearNewsCache } from "@/lib/news";
import { clearAllRecentSearches } from "@/lib/recent-searches";

/** `localStorage`: the entrance was shown on this device (value `"1"`). Never cleared. */
export const ACCESS_ENTRANCE_KEY = "fn-accesso-entrata";

/** `sessionStorage`: the mail typed in the sign-in page, carried to the sign-up page. */
export const ACCESS_MAIL_KEY = "fn-accesso-mail";

export function clearDeviceData(): void {
  clearAllRecentSearches();
  clearLens();
  clearNewsCache();
  clearCasaView();
  try {
    window.sessionStorage.removeItem(ACCESS_MAIL_KEY);
  } catch {
    // No storage (private mode, server): nothing to clear.
  }
}
