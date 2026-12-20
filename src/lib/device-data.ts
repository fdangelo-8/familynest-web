/**
 * Everything this browser keeps for the person who is signed in (LEZIONI:
 * «Dati locali cancellati solo da "Esci" del profilo»): recent searches, the
 * lens of the session, the copy of the news and the view chosen in Casa. One function, called on every
 * way out (the sign-out forms, the deletion of the account) and on the
 * sign-in page, where nobody is signed in. Never throws.
 */

import { clearCasaView } from "@/lib/casa-view";
import { clearLens } from "@/lib/lens";
import { clearNewsCache } from "@/lib/news";
import { clearAllRecentSearches } from "@/lib/recent-searches";

export function clearDeviceData(): void {
  clearAllRecentSearches();
  clearLens();
  clearNewsCache();
  clearCasaView();
}
