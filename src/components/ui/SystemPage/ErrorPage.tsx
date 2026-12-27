"use client";

import { useState } from "react";
import { messages, pageTitle } from "@/lib/brand";
import { SystemPage } from "./SystemPage";

const texts = messages.systemPages.error;

/**
 * Whole-page error of the system pages (`error.tsx` of `(pubblico)` and of
 * `onboarding`, and `global-error.tsx`): «Riprova» runs `retry()`, shows the
 * spinner and cannot be tapped twice. Shows no code, no message and no
 * `digest` (A23 #556 §6).
 */
export function ErrorPage({ retry }: { retry: () => void }) {
  const [retrying, setRetrying] = useState(false);
  return (
    <>
      <title>{pageTitle(texts.browserTitle)}</title>
      <SystemPage
        eyebrow={texts.eyebrow}
        title={texts.title}
        text={texts.text}
        primary={{
          label: texts.action,
          loading: retrying,
          onClick: () => {
            setRetrying(true);
            // Re-fetches the data and re-renders; if it fails again the page
            // comes back as it was.
            retry();
          },
        }}
      />
    </>
  );
}
