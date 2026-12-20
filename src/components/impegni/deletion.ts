import type { ToastOptions } from "@/components/ui/Toast/ToastProvider";
import { toDayKey } from "@/lib/datetime";
import { it } from "@/lib/i18n/messages/it";
import {
  addPendingDeletion,
  cancelPendingDeletion,
  commitPendingDeletion,
  type DeleteScope,
} from "@/lib/pending-deletions";
import { createClient } from "@/lib/supabase/client";
import type { DetailOccurrence } from "./occurrence";
import { deleteEvent } from "./save";

/**
 * Elimination with «Annulla» (A3 #536, §3 of the specification). After the
 * confirmation the deletion is not sent: it waits «in attesa» for the seconds
 * of the message (`@/lib/pending-deletions` hides it from every reading).
 * - «Annulla» takes it out of the list: nothing is sent.
 * - End of the message, or another message in its place: it is sent.
 * - The app goes to the background or the tab closes: it is sent at once with
 *   `keepalive`, and when the person comes back the message closes (it would
 *   offer an «Annulla» that no longer does anything).
 * - If the request fails the occurrence shows again and the message says so.
 * It lives outside the page: the page is gone after the confirmation.
 */
export function startDeletion(args: {
  occurrence: Pick<DetailOccurrence, "id" | "occurrenceDate" | "startsAt">;
  scope: DeleteScope;
  /** «Eliminato mercoledì 13 gennaio: Nuoto Sofia.» */
  text: string;
  showToast: (options: ToastOptions) => void;
  hideToast: () => void;
}): void {
  const { occurrence, scope, text, showToast, hideToast } = args;
  const eventId = occurrence.id;
  const day = toDayKey(occurrence.startsAt);
  const stop = { current: () => {} };

  addPendingDeletion({
    eventId,
    day,
    scope,
    send: ({ keepalive }) =>
      deleteEvent(createClient(), occurrence, scope, { keepalive }),
  });

  // Back from the background: the deletion has left, the message goes.
  const onVisibilityChange = () => {
    if (document.visibilityState === "visible") hideToast();
  };
  document.addEventListener("visibilitychange", onVisibilityChange);
  stop.current = () =>
    document.removeEventListener("visibilitychange", onVisibilityChange);

  showToast({
    text,
    onUndo: () => cancelPendingDeletion(eventId, day),
    onClose: () => {
      stop.current();
      // After «Annulla» there is nothing waiting and this does nothing.
      void commitPendingDeletion(eventId, day).then((outcome) => {
        if (outcome === "failed") {
          showToast({ text: it.impegno.deleteFailed });
        }
      });
    },
  });
}
