"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PageError } from "@/components/ui/PageError/PageError";
import { it } from "./messages/it";

/**
 * Whole-page error of a settings page: no partial content. The title of the
 * page stays, «Riprova» reads the page again.
 */
export function SettingsError({ title }: { title: string }) {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  return (
    <>
      <h1 className="impostazioni__titolo">{title}</h1>
      <PageError
        headingLevel={2}
        icon="circle-alert"
        title={it.readingFailedTitle}
        text={it.readingFailedText}
        retrying={retrying}
        onRetry={() => startTransition(() => router.refresh())}
        exit={{ label: it.backToToday, href: "/oggi" }}
        className="impostazioni__gruppo"
      />
    </>
  );
}
