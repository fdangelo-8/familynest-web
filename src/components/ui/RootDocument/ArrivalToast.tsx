"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { takeArrivalToast, type ArrivalToastKind } from "@/lib/arrival-toast";
import { it } from "@/lib/i18n/messages/it";

const TEXTS: Record<ArrivalToastKind, string> = {
  "password-saved": it.accesso.passwordSaved,
};

/**
 * Shows the toast left by the page we come from (see `arrival-toast.ts`).
 * Put in the root layouts of the pages with an account. `withoutNav`: the
 * pages of this layout have no bottom navigation (the onboarding).
 * Renders nothing.
 */
export function ArrivalToast({ withoutNav }: { withoutNav?: boolean }) {
  const { showToast } = useToast();

  useEffect(() => {
    const kind = takeArrivalToast();
    if (kind) showToast({ text: TEXTS[kind], withoutNav });
    // Once, when the page arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
