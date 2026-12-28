"use client";

import { useEffect } from "react";
import {
  useToast,
  type ToastOptions,
} from "@/components/ui/Toast/ToastProvider";
import { takeArrivalToast, type ArrivalToastKind } from "@/lib/arrival-toast";
import { it } from "@/lib/i18n/messages/it";

/**
 * The text of each toast. «Nuova password salvata» says with which account the
 * person is in (#553 S12): the address is read from the session of this
 * browser, it is never kept in the storage that carries the toast.
 */
async function build(kind: ArrivalToastKind): Promise<ToastOptions> {
  const options: ToastOptions = {
    text: it.accessoA20.passwordSaved,
    icon: "check",
    duration: 4000,
  };
  if (kind !== "password-saved") return options;
  try {
    // Loaded only when needed: the layouts that show a toast do not carry the
    // client, and a browser that blocks its storage cannot break them.
    const { createClient } = await import("@/lib/supabase/client");
    const { data } = await createClient().auth.getSession();
    const email = data.session?.user.email;
    if (email) return { ...options, emphasis: email, after: "." };
  } catch {
    // Without the address the sentence ends where it is.
  }
  return { ...options, text: `${options.text}.` };
}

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
    if (!kind) return;
    void build(kind).then((options) =>
      showToast({ ...options, withoutNav } as ToastOptions),
    );
    // Once, when the page arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
