"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessFrame,
  type AccessPhrase,
} from "@/components/ui/AccessFrame/AccessFrame";
import { Button } from "@/components/ui/Button/Button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { brandRich, pageTitle } from "@/lib/brand";
import { t as format } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { NetworkNotice } from "./Notices";
import { useCooldown } from "./useCooldown";

const t = it.accessoA20;

/**
 * «Conferma la tua mail» and «Guarda la posta»: the icon, the title, the
 * sentence with the address, «Manda di nuovo la mail» (40 seconds between two
 * mails) and, for the first one, «Cambia indirizzo». The address lives only in
 * the memory of the page.
 */
export function CheckMailView({
  phrase,
  title,
  text,
  email,
  back,
  onResend,
  resentText,
  startWaiting,
  onChangeAddress,
  footer,
}: {
  phrase: AccessPhrase;
  title: string;
  /** Sentence with `<b>{mail}</b>` */
  text: string;
  email: string;
  /** Arrow of the phone */
  back: ReactNode;
  /** `network` shows the error; a rate limit is `ok` (CA-S3) */
  onResend: () => Promise<"ok" | "network">;
  resentText: string;
  /** False when the person arrives from «mail not confirmed» */
  startWaiting: boolean;
  onChangeAddress?: () => void;
  /** «Torna all'accesso», at the bottom */
  footer: ReactNode;
}) {
  const { showToast } = useToast();
  const cooldown = useCooldown(startWaiting);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The view changes without a new address: the title takes the focus.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  // The same address, another page for who reads the tab name.
  useEffect(() => {
    const before = document.title;
    document.title = pageTitle(title);
    return () => {
      document.title = before;
    };
  }, [title]);

  async function resend() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFailed(false);
    const outcome = await onResend();
    busy.current = false;
    setPending(false);
    if (outcome === "network") {
      setFailed(true);
      return;
    }
    showToast({ text: resentText, icon: "check", withoutNav: true });
    cooldown.start();
  }

  const wait =
    cooldown.secondsLeft === 1
      ? it.accesso.resendWaitOne
      : format(it.accesso.resendWait, { seconds: cooldown.secondsLeft });

  return (
    <main tabIndex={-1}>
      <AccessFrame phrase={phrase} back={back}>
        <Icon name="mail" size="xl" className="accesso-icona" />
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="accesso-titolo accesso-titolo--icona t-titolo-pagina"
        >
          {title}
        </h1>
        <p className="accesso-testo accesso-testo--vista">
          {brandRich(
            text,
            { b: (children) => <b className="accesso-mail">{children}</b> },
            { mail: email },
          )}
        </p>
        <List flush className="accesso-righe">
          <ListRow
            icon="refresh-cw"
            title={it.accesso.resendTitle}
            text={cooldown.waiting ? wait : undefined}
            textId="accesso-mail-attesa"
            waiting={cooldown.waiting}
            busy={pending}
            readyText={it.accesso.resendReady}
            onClick={() => void resend()}
          />
          {onChangeAddress ? (
            <ListRow
              icon="pencil"
              title={t.changeAddress}
              arrow
              onClick={onChangeAddress}
            />
          ) : null}
        </List>
        {failed ? (
          <div className="accesso-blocco">
            <NetworkNotice
              text={t.resendFailed}
              onRetry={() => void resend()}
            />
          </div>
        ) : (
          <p
            className={cx(
              "accesso-piccolo",
              !onChangeAddress && "accesso-piccolo--largo",
            )}
          >
            {t.spam}
          </p>
        )}
        {footer}
      </AccessFrame>
    </main>
  );
}

/** «Torna all'accesso» as the outlined button at the bottom of these views. */
export function BackToAccessFooter({
  onClick,
  computerOnly = false,
}: {
  onClick?: () => void;
  /** «Conferma la tua mail» has it only on the computer */
  computerOnly?: boolean;
}) {
  return (
    <div
      className={cx(
        "accesso-pagina__piede accesso-piede--vicino",
        computerOnly && "accesso-solo-computer",
      )}
    >
      <Button
        variant="secondary"
        full
        href={onClick ? undefined : "/accesso"}
        onClick={onClick}
      >
        {t.toAccess}
      </Button>
    </div>
  );
}
