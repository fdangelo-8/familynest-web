"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { linkLifetimeText } from "@/lib/auth/link-lifetime";
import { brandText } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";

export type ExpiredScreenProps =
  | {
      kind: "invito";
      /** `null`: the invitation is not an expired one, nothing to ask */
      inviterName: string | null;
      /** Signed in (without a Nest): the second action does not go to sign in */
      signedIn: boolean;
    }
  | {
      kind: "password" | "conferma";
      /** This browser remembers the address the link was asked for */
      remembered: boolean;
    };

const texts = it.systemPages.expired;
const ROUTE = "/accesso/link-scaduto/richiesta";
const SENT_MS = 60_000;

/** Where the person goes without a remembered address: the form, as before. */
const FORM = {
  password: "/accesso/password-dimenticata",
  conferma: "/accesso",
} as const;

const ACCESS_PHRASE = {
  title: [it.claim.first, it.claim.second],
  lead: texts.scene.accessLead,
} as const;
const LOST_PHRASE = {
  title: texts.scene.lostTitle,
  lead: texts.scene.lostLead,
} as const;

/**
 * The request of the main button: spinner, then «Richiesta mandata» for 60
 * seconds, or the error. `onMissing` runs when the server has nothing to ask
 * with any more (the cookie is gone).
 */
function useRequest(kind: ExpiredScreenProps["kind"], onMissing: () => void) {
  const [phase, setPhase] = useState<"idle" | "loading" | "sent" | "error">(
    "idle",
  );
  const busy = useRef(false);

  useEffect(() => {
    if (phase !== "sent") return;
    const timer = window.setTimeout(() => setPhase("idle"), SENT_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  async function ask() {
    if (busy.current) return;
    busy.current = true;
    setPhase("loading");
    let status = 0;
    try {
      const response = await fetch(ROUTE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo: kind }),
      });
      status = response.status;
    } catch {
      status = 0;
    }
    busy.current = false;
    if (status === 200) {
      setPhase("sent");
      return;
    }
    if (status === 409) {
      setPhase("idle");
      onMissing();
      return;
    }
    setPhase("error");
  }

  return {
    phase,
    action: (label: string) => ({
      label: phase === "sent" ? texts.sent : label,
      onClick: () => void ask(),
      loading: phase === "loading",
      inactive: phase === "sent",
    }),
    alert: phase === "error" ? texts.failed : undefined,
  };
}

function InviteExpired({
  inviterName,
  signedIn,
}: {
  inviterName: string | null;
  signedIn: boolean;
}) {
  const router = useRouter();
  const request = useRequest("invito", () => router.refresh());
  const copy = texts.invite;
  // Signed in, /accesso would lead back here through the invitation cookie:
  // the cookie goes first, then one's own Nest. Never prefetched: asking for
  // the address is enough to delete the cookie.
  const secondary = signedIn
    ? {
        label: brandText(copy.secondarySignedIn),
        href: "/invito/chiudi?vai=onboarding",
        prefetch: false as const,
      }
    : { label: copy.secondary, href: "/accesso" };
  const halves = { phrase: ACCESS_PHRASE };

  if (!inviterName) {
    return (
      <SystemPage
        eyebrow={copy.eyebrow}
        title={copy.title}
        text={copy.textNoName}
        secondary={secondary}
        halves={halves}
      />
    );
  }

  const values = { nome: inviterName };
  return (
    <SystemPage
      eyebrow={copy.eyebrow}
      title={copy.title}
      text={
        <>
          <span className="pagina-sistema__solo-telefono">
            {t(copy.text, values)}
          </span>
          <span className="pagina-sistema__solo-computer">
            {t(copy.textDesktop, values)}
          </span>
        </>
      }
      primary={request.action(copy.action)}
      secondary={secondary}
      alert={request.alert}
      status={request.phase === "sent" ? t(copy.sentStatus, values) : undefined}
      halves={halves}
    />
  );
}

function LinkExpired({
  kind,
  remembered,
}: {
  kind: "password" | "conferma";
  remembered: boolean;
}) {
  const router = useRouter();
  const request = useRequest(kind, () => router.push(FORM[kind]));
  const password = kind === "password";
  const copy = password ? texts.password : texts.confirm;
  const without = password ? texts.noAddress.password : texts.noAddress.confirm;
  const values = { durata: linkLifetimeText() };
  // Without the address the confirmation link already leads to /accesso: no
  // second link there (#461).
  const secondary =
    remembered || password
      ? { label: copy.secondary, href: "/accesso" }
      : undefined;

  return (
    <SystemPage
      eyebrow={copy.eyebrow}
      title={copy.title}
      text={t(remembered ? copy.text : without.text, values)}
      primary={
        remembered
          ? request.action(copy.action)
          : { label: without.action, href: FORM[kind] }
      }
      secondary={secondary}
      alert={request.alert}
      status={request.phase === "sent" ? texts.sentStatus : undefined}
      halves={{
        phrase: password ? LOST_PHRASE : ACCESS_PHRASE,
        secondaryStart: true,
      }}
    />
  );
}

/**
 * `/accesso/link-scaduto` (A23 #556): one page for a link that is expired,
 * already used or not valid (Supabase does not tell them apart reliably), in
 * three variants: invitation, new password, address confirmation.
 */
export function ExpiredScreen(props: ExpiredScreenProps) {
  return props.kind === "invito" ? (
    <InviteExpired inviterName={props.inviterName} signedIn={props.signedIn} />
  ) : (
    <LinkExpired kind={props.kind} remembered={props.remembered} />
  );
}
