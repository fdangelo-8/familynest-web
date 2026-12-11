import { Suspense } from "react";
import { SettingsNav } from "@/components/impostazioni/SettingsNav";
import {
  SettingsNavLoader,
  settingsNavItems,
} from "@/components/impostazioni/SettingsNavLoader";

/**
 * Frame of the settings pages (A18, #551). On a computer the list of the
 * pages sits on the left and the chosen page on the right; on a phone only
 * the page shows (CSS). The layout is not a guard: every page calls
 * `requireNest()` first.
 */
export default function SettingsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--impostazioni">
      <div className="impostazioni">
        <div className="impostazioni__elenco">
          <Suspense fallback={<SettingsNav items={settingsNavItems()} />}>
            <SettingsNavLoader />
          </Suspense>
        </div>
        <div className="impostazioni__filo" aria-hidden="true" />
        <div className="impostazioni__colonna">{children}</div>
      </div>
    </main>
  );
}
