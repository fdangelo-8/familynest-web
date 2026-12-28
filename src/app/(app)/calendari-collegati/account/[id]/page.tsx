import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AccountView } from "@/components/calendari-collegati/AccountView";
import { CalendarsError } from "@/components/calendari-collegati/CalendarsError";
import { messages, pageTitle } from "@/lib/brand";
import { LINK_RESULT_COOKIE, parseLinkResult } from "@/lib/calendar-sync/oauth";
import { requireNest } from "@/lib/nest-frame";
import { loadAccount } from "../../load";

export const metadata: Metadata = {
  // No name, service, mail or calendar in the title (CA-36).
  title: pageTitle(messages.calendariCollegati.accountPageTitle),
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const frame = await requireNest();
  const { id } = await params;
  const loaded =
    frame.failed || !frame.me
      ? ({ ok: false } as const)
      : await loadAccount(id, frame.me.name).catch(
          () => ({ ok: false }) as const,
        );
  if (!loaded.ok) return <CalendarsError />;
  if (!loaded.data) notFound();

  const linkNotice = parseLinkResult(
    (await cookies()).get(LINK_RESULT_COOKIE)?.value,
  );

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--collegati">
      <AccountView {...loaded.data} linkNotice={linkNotice} />
    </main>
  );
}
