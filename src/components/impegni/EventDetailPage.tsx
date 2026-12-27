"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { isValidDayKey, startOfDay } from "@/lib/datetime";
import { eventHref } from "@/lib/household-events";
import { EventDetailBody } from "./EventDetailBody";
import { calendarHref } from "./model";
import type { DetailOccurrence } from "./occurrence";

/** The id in `/impegni/<id>`, or null for any other address. */
function idFromPath(pathname: string): string | null {
  const match = /^\/impegni\/([^/]+)\/?$/.exec(pathname);
  return match?.[1] ?? null;
}

/**
 * Dettaglio impegno (A3 #536): everything about one occurrence of an event,
 * and the way to change, edit or delete it. The event is read in the browser
 * after the server has checked session and Nest, so loading and errors are the
 * page's own and the server HTML carries nothing of the event. What is on
 * screen is `EventDetailBody`, the same of the panel (#1024).
 */
export function EventDetailPage({
  eventId: firstEventId,
  day: firstDay,
}: {
  eventId: string;
  /** `giorno` of the address, if valid */
  day: string | null;
}) {
  // What the page shows is what the address says now, not the props: a save
  // changes the address with `history.replaceState`, and coming back with
  // «Indietro» the router restores the props it had before the save.
  const pathname = usePathname();
  const queryDay = useSearchParams().get("giorno");
  // With a sheet open over the page (Add, search) the address is not the
  // page's: keep the last id and day read from its own address.
  const [shown, setShown] = useState({
    eventId: idFromPath(pathname) ?? firstEventId,
    day:
      queryDay === null ? firstDay : isValidDayKey(queryDay) ? queryDay : null,
  });
  const addressId = idFromPath(pathname);
  if (addressId !== null) {
    const addressDay =
      queryDay === null ? firstDay : isValidDayKey(queryDay) ? queryDay : null;
    if (shown.eventId !== addressId || shown.day !== addressDay) {
      setShown({ eventId: addressId, day: addressDay });
    }
  }
  const router = useRouter();

  // Same page, new address: no new entry in the history.
  const handleSaved = useCallback((id: string, day: string) => {
    window.history.replaceState(null, "", eventHref(id, startOfDay(day)));
  }, []);

  const handleDeleted = useCallback(
    (occurrence: DetailOccurrence) => {
      router.push(calendarHref(occurrence.startsAt));
    },
    [router],
  );

  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--impegno pagina-desktop pagina-desktop--centrata"
    >
      <EventDetailBody
        variant="page"
        eventId={shown.eventId}
        day={shown.day}
        onSaved={handleSaved}
        onDeleted={handleDeleted}
      />
    </main>
  );
}
