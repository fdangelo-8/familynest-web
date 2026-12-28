import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CalendarsError } from "@/components/calendari-collegati/CalendarsError";
import { CalendarsView } from "@/components/calendari-collegati/CalendarsView";
import { PLACEHOLDERS } from "@/lib/app-routes";
import { LINK_RESULT_COOKIE, parseLinkResult } from "@/lib/calendar-sync/oauth";
import { requireNest } from "@/lib/nest-frame";
import { loadLinkedCalendars } from "./load";

export const metadata: Metadata = {
  // Neither the mail nor a calendar name are in the title: it ends up in the history.
  title: PLACEHOLDERS["calendari-collegati"].browserTitle,
};

export default async function Page() {
  // Session and Nest check before anything else (the layout is not a guard).
  const frame = await requireNest();

  // The way back from the provider leaves one short cookie with the provider
  // and one word (no mail, no id): the page shows it once.
  const linkNotice = parseLinkResult(
    (await cookies()).get(LINK_RESULT_COOKIE)?.value,
  );

  const loaded =
    frame.failed || !frame.me
      ? ({ ok: false } as const)
      : await loadLinkedCalendars(
          frame.me.name,
          linkNotice?.result === "already_linked" ||
            linkNotice?.result === "relinked"
            ? linkNotice.provider
            : null,
        ).catch(() => ({ ok: false }) as const);
  if (!loaded.ok) return <CalendarsError />;

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--collegati">
      <CalendarsView {...loaded.data} linkNotice={linkNotice} />
    </main>
  );
}
