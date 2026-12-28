"use client";

import { useEffect, useRef } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { it } from "@/lib/i18n/messages/it";

/**
 * The notice of an error that comes from outside the fields (network, server,
 * provider). It takes the focus when it appears, unless `focus` is false.
 */
export function NetworkNotice({
  text,
  onRetry,
  focus = true,
}: {
  text: string;
  onRetry?: () => void;
  focus?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
    // Only when the notice appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Alert
      variant="errore"
      role="alert"
      icon="wifi-off"
      alertRef={ref}
      tabIndex={-1}
      action={
        onRetry ? (
          <Button variant="link" onClick={onRetry}>
            {it.retry}
          </Button>
        ) : undefined
      }
    >
      {text}
    </Alert>
  );
}

/** Too many requests: informative, never a technical error. */
export function LimitNotice({ text }: { text: string }) {
  return (
    <Alert variant="info" role="status" icon="clock">
      {text}
    </Alert>
  );
}
