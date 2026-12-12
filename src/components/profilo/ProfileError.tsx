"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PageError } from "@/components/ui/PageError/PageError";
import { it } from "./messages/it";

/**
 * Whole-page error of «Il tuo profilo»: none of the three blocks, no name and
 * no mail. On a computer it sits in the left column. «Riprova» reads the page
 * again.
 */
export function ProfileError() {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <div className="colonne-profilo">
        <div className="colonne-profilo__colonna">
          <PageError
            headingLevel={1}
            icon="circle-alert"
            retrying={retrying}
            onRetry={() => startTransition(() => router.refresh())}
            exit={{ label: it.backToToday, href: "/oggi" }}
          />
        </div>
      </div>
    </main>
  );
}
