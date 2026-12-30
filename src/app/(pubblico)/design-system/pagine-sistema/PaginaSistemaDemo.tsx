"use client";

import { useEffect, useRef, useState } from "react";
import { OfflineView } from "@/components/offline/OfflinePage";
import { SystemPage } from "@/components/ui/SystemPage/SystemPage";
import { ErrorPage } from "@/components/ui/SystemPage/ErrorPage";
import { linkLifetimeText } from "@/lib/auth/link-lifetime";
import { brandText, messages } from "@/lib/brand";
import { t } from "@/lib/i18n";
import type { SystemPageExample } from "./examples";

const texts = messages.systemPages;
/** A made-up name: the gallery reads no data. */
const INVITER = "Laura";
const SENT_SECONDS = 60;

/**
 * One example of the system pages with the same texts and structure as the
 * app (`SystemPage`, #868). The two expired links run a fake request: spinner,
 * then «Richiesta mandata» for 60 seconds (or the error, for `-errore`).
 */
export function PaginaSistemaDemo({ example }: { example: SystemPageExample }) {
  if (example === "404") {
    // As in the app: inside the frame, with no mark (decision D-A23-2)
    return (
      <SystemPage
        brand={false}
        eyebrow={texts.notFound.eyebrow}
        title={texts.notFound.title}
        text={texts.notFound.text}
        primary={{ label: texts.notFound.action, href: "/oggi" }}
      />
    );
  }
  if (example === "errore") return <ErrorDemo />;
  // «Senza rete» (#148): the retry does nothing here
  if (example === "senza-rete" || example === "senza-rete-installata") {
    return (
      <OfflineView
        form={example === "senza-rete" ? "browser" : "installed"}
        retrying={false}
        onRetry={() => undefined}
        announcement=""
        today="Mercoledì 17 novembre"
      />
    );
  }
  if (example === "manutenzione") {
    return (
      <SystemPage
        eyebrow={texts.maintenance.eyebrow}
        title={texts.maintenance.title}
        text={`${brandText(texts.maintenance.text)} ${t(
          texts.maintenance.untilToday,
          { ora: "6:30" },
        )}`}
      />
    );
  }
  return <ExpiredDemo example={example} />;
}

/** The retry of the error page does nothing here: it only shows the spinner. */
function ErrorDemo() {
  return <ErrorPage retry={() => undefined} />;
}

function ExpiredDemo({ example }: { example: SystemPageExample }) {
  const isInvite = example === "link-scaduto";
  const failing = example === "link-scaduto-errore";
  const [phase, setPhase] = useState<"idle" | "loading" | "sent" | "error">(
    "idle",
  );
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, []);

  const copy = isInvite ? texts.expired.invite : texts.expired.password;
  const text = isInvite ? (
    <>
      <span className="pagina-sistema__solo-telefono">
        {t(texts.expired.invite.text, { nome: INVITER })}
      </span>
      <span className="pagina-sistema__solo-computer">
        {t(texts.expired.invite.textDesktop, { nome: INVITER })}
      </span>
    </>
  ) : (
    t(texts.expired.password.text, { durata: linkLifetimeText() })
  );
  // The two halves from 900 px, with the phrases of the app (#556)
  const halves = isInvite
    ? {
        phrase: {
          title: [messages.claim.first, messages.claim.second],
          lead: texts.expired.scene.accessLead,
        },
      }
    : {
        phrase: {
          title: texts.expired.scene.lostTitle,
          lead: texts.expired.scene.lostLead,
        },
        secondaryStart: true,
      };

  function ask() {
    setPhase("loading");
    timers.current.push(
      window.setTimeout(() => {
        if (failing) {
          setPhase("error");
          return;
        }
        setPhase("sent");
        timers.current.push(
          window.setTimeout(() => setPhase("idle"), SENT_SECONDS * 1000),
        );
      }, 600),
    );
  }

  return (
    <SystemPage
      eyebrow={copy.eyebrow}
      title={copy.title}
      text={text}
      primary={{
        label: phase === "sent" ? texts.expired.sent : copy.action,
        onClick: ask,
        loading: phase === "loading",
        inactive: phase === "sent",
      }}
      secondary={{ label: copy.secondary, href: "/accesso" }}
      halves={halves}
      alert={phase === "error" ? texts.expired.failed : undefined}
      status={
        phase === "sent"
          ? isInvite
            ? t(texts.expired.invite.sentStatus, { nome: INVITER })
            : texts.expired.sentStatus
          : undefined
      }
    />
  );
}
