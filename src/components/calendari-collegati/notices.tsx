"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { brandRich, brandText, messages } from "@/lib/brand";
import { ConnectForm } from "./ConnectForm";
import { PROVIDER_NAME, type LinkNotice, type ProviderKey } from "./model";

const texts = messages.calendariCollegati;

export const bold = { b: (children: ReactNode) => <b>{children}</b> };

/** «Sei offline.»: stays on top; the app retries by itself. */
export function OfflineNotice({ loadedAt }: { loadedAt: string }) {
  return (
    <Alert variant="offline">
      {brandText(texts.offlineText, { time: loadedAt })}
    </Alert>
  );
}

/**
 * The access of an account has expired: «Collega di nuovo» goes straight to the
 * service; for iCloud, which has no page of its own, it opens its sheet.
 */
export function ReconnectNotice({
  provider,
  text,
  online,
  onReconnectICloud,
}: {
  provider: ProviderKey;
  text: string;
  online: boolean;
  onReconnectICloud: () => void;
}) {
  return (
    <Alert
      variant="errore"
      icon="triangle-alert"
      action={
        provider === "icloud" ? (
          <Button
            variant="link"
            inactive={!online}
            aria-haspopup="dialog"
            onClick={online ? onReconnectICloud : undefined}
          >
            {texts.reconnectAction}
          </Button>
        ) : (
          <ConnectForm provider={provider}>
            {(loading) => (
              <Button
                variant="link"
                type="submit"
                loading={loading}
                inactive={!online}
              >
                {texts.reconnectAction}
              </Button>
            )}
          </ConnectForm>
        )
      }
    >
      {text}
    </Alert>
  );
}

/**
 * The sentence of the way back from the provider when it went wrong, or null
 * (success is a toast).
 */
export function linkProblem(notice: LinkNotice | null): ReactNode {
  if (!notice) return null;
  const provider = PROVIDER_NAME[notice.provider];
  switch (notice.result) {
    case "linked":
    case "already_linked":
    case "relinked":
      return null;
    case "denied":
      return brandRich(texts.denied, bold, { provider });
    case "no_calendar_permission":
      return notice.provider === "outlook"
        ? texts.noPermissionOutlook
        : brandRich(texts.noPermissionGoogle, bold, { provider });
    case "admin_approval":
      return brandText(texts.adminApproval, { name: PROVIDER_NAME.outlook });
    case "not_configured":
      return brandText(texts.notConfigured);
    case "limit":
      return texts.limit;
    default:
      return brandRich(texts.failed, bold, { provider });
  }
}

/** The notice on top of the page for a way back that went wrong. */
export function LinkAlert({
  notice,
  online,
}: {
  notice: LinkNotice;
  online: boolean;
}) {
  const retry =
    notice.result === "not_configured" ||
    notice.result === "limit" ? undefined : (
      <ConnectForm provider={notice.provider}>
        {(loading) => (
          <Button
            variant="link"
            type="submit"
            loading={loading}
            inactive={!online}
          >
            {messages.retry}
          </Button>
        )}
      </ConnectForm>
    );
  return notice.result === "denied" ? (
    // Information, not an error; announced at once because the adult has just
    // come back and is waiting for the outcome (#34, CA-7).
    <Alert variant="info" role="alert" action={retry}>
      {linkProblem(notice)}
    </Alert>
  ) : (
    <Alert
      variant="errore"
      icon={notice.result === "failed" ? "wifi-off" : undefined}
      action={retry}
    >
      {linkProblem(notice)}
    </Alert>
  );
}

/**
 * The adult is back from the provider: the short cookie is deleted and a
 * success is told once with a toast.
 */
export function useLinkToast(
  notice: LinkNotice | null,
  email: string | null,
  onLinked?: () => void,
) {
  const { showToast } = useToast();
  const shown = useRef(false);
  const linkedRef = useRef(onLinked);
  useEffect(() => {
    linkedRef.current = onLinked;
  });
  useEffect(() => {
    if (!notice || shown.current) return;
    shown.current = true;
    // A route, not a server action: an action that changes a cookie makes
    // Next render the page again and the title leaves the head (#590).
    void fetch("/api/calendar-sync/link-result", { method: "POST" }).catch(
      () => undefined,
    );
    if (notice.result === "already_linked" || notice.result === "relinked") {
      if (email) {
        showToast({
          lead: email,
          text:
            notice.result === "relinked"
              ? texts.toastRelinked
              : texts.toastAlready,
          withoutNav: true,
        });
      }
      return;
    }
    if (notice.result !== "linked") return;
    showToast({
      lead: PROVIDER_NAME[notice.provider],
      text: texts.toastLinked,
      withoutNav: true,
    });
    linkedRef.current?.();
  }, [notice, email, showToast]);
}

/*
 * «Scollega» happens on the page of the account and is told on the list: this
 * carries it across the navigation, in the memory of the browser only.
 */
export type Unlinked = { accountId: string; provider: ProviderKey };
let pending: Unlinked | null = null;

export function announceUnlinked(value: Unlinked) {
  pending = value;
}

export function takeUnlinked(): Unlinked | null {
  const value = pending;
  pending = null;
  return value;
}

/* A new iCloud account is told on its own page, carried in the same way. */
let linked: string | null = null;

export function announceLinked(accountId: string) {
  linked = accountId;
}

export function takeLinked(accountId: string): boolean {
  if (linked !== accountId) return false;
  linked = null;
  return true;
}
