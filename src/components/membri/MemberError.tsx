"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PageError } from "@/components/ui/PageError/PageError";
import { it } from "./messages/it";

/**
 * Whole-page error of the member page: no partial content. The bar stays;
 * «Riprova» reads the page again.
 */
export function MemberError() {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--membro">
      <PageError
        headingLevel={1}
        icon="circle-alert"
        retrying={retrying}
        onRetry={() => startTransition(() => router.refresh())}
        exit={{ label: it.backToToday, href: "/oggi" }}
      />
    </main>
  );
}
