"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PageError } from "@/components/ui/PageError/PageError";
import { messages } from "@/lib/brand";

/**
 * Whole-page error of «Calendari collegati»: no partial content, no mail and
 * no calendar name. The bars stay; «Riprova» reads the page again.
 */
export function CalendarsError() {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--collegati">
      <div className="collegati">
        <h1 className="collegati__titolo">
          {messages.calendariCollegati.title}
        </h1>
        <PageError
          headingLevel={2}
          className="collegati__gruppo"
          retrying={retrying}
          onRetry={() => startTransition(() => router.refresh())}
          exit={{
            label: messages.calendariCollegati.backToToday,
            href: "/oggi",
          }}
        />
      </div>
    </main>
  );
}
