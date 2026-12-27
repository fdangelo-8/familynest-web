import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Brand } from "@/components/ui/Brand/Brand";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { it } from "@/lib/i18n/messages/it";
import { brandText, messages, pageTitle } from "@/lib/brand";
import {
  MAINTENANCE_ENV,
  maintenanceUntilText,
  readMaintenance,
} from "@/lib/maintenance";

const texts = messages.systemPages.maintenance;

export const metadata: Metadata = {
  title: pageTitle(texts.browserTitle),
  robots: "noindex",
};

/**
 * «Torniamo tra poco» (A23 #556 §5). While `MAINTENANCE_UNTIL` is set,
 * `src/proxy.ts` answers every page request with this page and a 503; with
 * the variable off, the proxy sends this address to `/oggi`. It reads the
 * variable and the clock at request time, so it waits for the request.
 */
export default function MaintenancePage() {
  return (
    <Suspense
      fallback={
        <main
          id="contenuto"
          tabIndex={-1}
          className="pagina-sistema"
          aria-busy="true"
        >
          <div className="pagina-sistema__marchio">
            <Brand mark="barra" />
          </div>
          <VisuallyHidden>{it.loading}</VisuallyHidden>
        </main>
      }
    >
      <MaintenanceContent />
    </Suspense>
  );
}

async function MaintenanceContent() {
  await connection();
  const { until } = readMaintenance(process.env[MAINTENANCE_ENV]);
  const text = [brandText(texts.text), maintenanceUntilText(until, new Date())]
    .filter(Boolean)
    .join(" ");
  return <SystemPage eyebrow={texts.eyebrow} title={texts.title} text={text} />;
}
