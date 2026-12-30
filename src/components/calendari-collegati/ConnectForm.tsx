"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { OAuthProviderId } from "@/lib/calendar-sync/types";

/**
 * The way to a provider (#34 §10): a plain form that sends the browser, in the
 * same window, to the route of the server. The server draws `state` and PKCE,
 * keeps them in an HttpOnly cookie and answers with a redirect to the page of
 * Google or Microsoft. Nothing secret is ever in this page.
 *
 * `children` gets `loading`: from the submit until the page changes the
 * button shows its spinner; a second submit is ignored. Coming back with the
 * «Indietro» of the browser restores the page from memory, so the state is put
 * back then.
 */
export function ConnectForm({
  provider,
  id,
  className,
  onSubmitting,
  children,
}: {
  provider: OAuthProviderId;
  /** For a button outside the form (`form="<id>"`), as in the foot of a sheet */
  id?: string;
  className?: string;
  onSubmitting?: (leaving: boolean) => void;
  children: (loading: boolean) => ReactNode;
}) {
  const [loading, setLoading] = useState(false);
  const sent = useRef(false);

  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      sent.current = false;
      setLoading(false);
      onSubmitting?.(false);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, [onSubmitting]);

  return (
    <form
      id={id}
      className={className}
      method="post"
      action={`/calendari-collegati/collega/${provider}`}
      onSubmit={(event) => {
        if (sent.current) {
          event.preventDefault();
          return;
        }
        sent.current = true;
        setLoading(true);
        onSubmitting?.(true);
      }}
    >
      <input type="hidden" name="destination" value="page" />
      {children(loading)}
    </form>
  );
}
