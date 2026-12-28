"use client";

import { useEffect, useRef, useState } from "react";
import { AccessScene } from "@/components/ui/AccessFrame/AccessFrame";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar, type MemberColor } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import { HouseArch } from "@/components/ui/HouseArch/HouseArch";
import { LegalLine } from "@/components/ui/LegalLine/LegalLine";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import {
  accessErrorText,
  PROVIDER_NAME,
  startOAuthSignIn,
  type AccessError,
  type Provider,
} from "@/lib/auth/oauth";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { INVITE_COLOR_PATH } from "@/lib/invitations";
import { invitePhrase } from "./invite-scene";
import { claimLead, oneLine } from "./invite-text";

export type InviteWelcomeProps = {
  nestName: string;
  /** `null` when whoever invited has left the Nest */
  inviterName: string | null;
  inviterColor: MemberColor | null;
  message: string | null;
  /** «Invito valido ancora 6 giorni.» */
  expiryLead: string;
  initialError: AccessError | null;
};

function ErrorNotice({
  error,
  focusOnMount,
  onRetry,
}: {
  error: AccessError;
  focusOnMount: boolean;
  onRetry: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Back from the provider with an error: the screen reader reads it at once.
    if (focusOnMount) ref.current?.focus();
    // Only when the notice appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Alert
      variant={error.cancelled ? "info" : "errore"}
      icon={error.cancelled ? "info" : "wifi-off"}
      alertRef={ref}
      tabIndex={-1}
      action={
        <Button variant="link" onClick={onRetry}>
          {it.retry}
        </Button>
      }
    >
      {accessErrorText(error)}
    </Alert>
  );
}

/**
 * «Marco ti aspetta» (A22 #555): one `<main>` for both shapes. On a phone the
 * night screen with the roof of the house, on a computer two halves with the
 * scene on the left; only the texts that differ are written twice and one of
 * the two is hidden by CSS. Apple and Google start from the browser and come
 * back to the colour page: signing in does not make anyone join the Nest, only
 * «Continua» on the colour page does.
 */
export function InviteWelcome({
  nestName,
  inviterName,
  inviterColor,
  message,
  expiryLead,
  initialError,
}: InviteWelcomeProps) {
  const [error, setError] = useState<AccessError | null>(initialError);
  const [fromServer, setFromServer] = useState(initialError !== null);
  const [loading, setLoading] = useState<Provider | null>(null);
  const busy = useRef(false);

  // Back from the provider with the browser's button: no button stays loading.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        busy.current = false;
        setLoading(null);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function signIn(provider: Provider) {
    if (busy.current) return;
    setFromServer(false);
    setError(null);
    if (!navigator.onLine) {
      setError({ provider, cancelled: false });
      return;
    }
    busy.current = true;
    setLoading(provider);
    const result = await startOAuthSignIn(provider, {
      next: INVITE_COLOR_PATH,
    });
    // `started`: the browser is going to the provider, the loading state stays.
    if (result === "failed") {
      busy.current = false;
      setLoading(null);
      setError({ provider, cancelled: false });
    }
  }

  function retry() {
    if (error?.provider) {
      void signIn(error.provider);
    } else {
      setFromServer(false);
      setError(null);
    }
  }

  function providerButton(provider: Provider) {
    return (
      <Button
        variant="secondary"
        onNight
        full
        icon={provider === "apple" ? "apple" : undefined}
        loading={loading === provider}
        disabled={loading !== null && loading !== provider}
        onClick={() => void signIn(provider)}
      >
        {loading === provider
          ? t(it.accessoA20.signingWith, { provider: PROVIDER_NAME[provider] })
          : t(it.invito.enterWith, { provider: PROVIDER_NAME[provider] })}
      </Button>
    );
  }

  const hasInviter = inviterName !== null && inviterColor !== null;

  return (
    <div className="accesso-cornice">
      <AccessScene phrase={invitePhrase(inviterName, nestName)} time="giorno" />
      <main id="contenuto" tabIndex={-1} className="invito-ricevuto tema-notte">
        <div className="invito-ricevuto__gruppo">
          <HouseArch
            className="invito-ricevuto__tetto"
            people={
              hasInviter ? [{ name: inviterName, color: inviterColor }] : []
            }
            breathing={hasInviter}
          />
          <h1 className="invito-ricevuto__titolo">
            <span className="invito-ricevuto__solo-telefono">
              <span className="invito-ricevuto__riga">
                {`${claimLead(inviterName)} `}
              </span>
              <span className="invito-ricevuto__riga">
                {t(it.invito.inHouse, { house: nestName })}
              </span>
            </span>
            <span className="invito-ricevuto__solo-computer">
              {t(it.invito.enterHouse, { house: nestName })}
            </span>
          </h1>
          <p className="invito-ricevuto__testo invito-ricevuto__solo-computer">
            {inviterName
              ? t(it.invito.keptSeat, { name: inviterName })
              : it.invito.keptSeatUnknown}
          </p>
          {message && hasInviter ? (
            <figure className="messaggio-invito">
              <Avatar
                name={inviterName}
                color={inviterColor}
                size="m"
                nameShown
              />
              <figcaption className="messaggio-invito__nome">
                {inviterName}
              </figcaption>
              <blockquote className="messaggio-invito__testo">
                <VisuallyHidden>
                  {`${t(it.invito.messageFrom, { name: inviterName })} `}
                </VisuallyHidden>
                {oneLine(message)}
              </blockquote>
            </figure>
          ) : null}
          <div className="invito-ricevuto__azioni">
            {error ? (
              <ErrorNotice
                error={error}
                focusOnMount={fromServer}
                onRetry={retry}
              />
            ) : null}
            <Button onNight full href="/accesso" disabled={loading !== null}>
              {it.invito.enterWithMail}
            </Button>
            <p className="oppure">{it.accessoA20.or}</p>
            {providerButton("apple")}
            {providerButton("google")}
            <p className="invito-ricevuto__nota">
              {expiryLead}{" "}
              <span className="invito-ricevuto__solo-telefono">
                {it.invito.stayInBrowser}
              </span>
              <span className="invito-ricevuto__solo-computer">
                {it.invito.openOnPhone}
              </span>
            </p>
            <LegalLine className="invito-ricevuto__legale" />
          </div>
        </div>
      </main>
    </div>
  );
}
