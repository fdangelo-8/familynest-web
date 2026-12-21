"use client";

import { BarAction } from "@/components/ui/AppFrame/BarAction";
import { ChildSkeleton } from "./ChildSkeleton";
import { it } from "./messages/it";

/**
 * Shown inside the frame while the page opens. «Modifica» is in the bar but
 * does nothing yet; there is no name to read before the page is.
 */
export function ChildLoading() {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <BarAction
        icon="pencil"
        text={it.edit}
        label={it.edit}
        inactive
        onClick={() => undefined}
      />
      <ChildSkeleton />
    </main>
  );
}
