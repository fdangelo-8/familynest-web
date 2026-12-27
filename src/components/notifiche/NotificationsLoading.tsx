"use client";

import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "@/lib/i18n/messages/it";
import { PageHeader } from "./PageHeader";

/**
 * The page while it opens: the h1 and the shapes of the summary and of three
 * rows. Used by `loading.tsx` and by the page itself while it reads.
 */
export function NotificationsLoading() {
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina-desktop pagina-desktop--centrata"
    >
      <div className="notifiche">
        <PageHeader />
        <SkeletonGroup aria-live="polite" label={it.loading}>
          <Skeleton className="notifiche__scheletro-riepilogo" />
          <Skeleton className="notifiche__scheletro-titolo" />
          <div className="righe-scheletro">
            {[0, 1, 2].map((row) => (
              <div className="notifica" key={row}>
                <Skeleton
                  shape="cerchio"
                  className="notifiche__scheletro-capo"
                />
                <div className="notifica__corpo notifiche__scheletro-barre">
                  <Skeleton className="notifiche__scheletro-barra" />
                  <Skeleton className="notifiche__scheletro-barra notifiche__scheletro-barra--corta" />
                </div>
              </div>
            ))}
          </div>
        </SkeletonGroup>
      </div>
    </main>
  );
}
