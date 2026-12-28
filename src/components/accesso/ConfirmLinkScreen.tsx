"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { brandText, messages } from "@/lib/brand";
import { ALMOST_PHRASE, HOME_PHRASE } from "./phrases";

export type ConfirmLinkProps = {
  /** Data of the link: they go back in the body of the POST, never in an address */
  tokenHash: string;
  /** `recovery` is the link of «Password dimenticata» (#461, posts to /auth/recupero) */
  type: "email" | "signup" | "recovery";
  next?: string;
  /** Somebody is already signed in in this browser (read on the server) */
  current?: { email: string; destination: string };
};

// Texts of the two pages. The recovery ones (#461) are those of the designer's
// comment in the issue.
const COPY = {
  confirm: {
    id: "accesso-conferma-modulo",
    action: "/auth/confirm",
    title: "Conferma il tuo indirizzo",
    lead: brandText(messages.accesso.confirmLead),
    button: "Conferma l'indirizzo",
    busy: "Conferma in corso",
    // Between the address and the end of the sentence.
    other:
      "Se confermi, esci da questo account ed entri con quello della mail.",
  },
  recovery: {
    id: "accesso-recupero-modulo",
    action: "/auth/recupero",
    title: "Hai chiesto una nuova password",
    lead: "Tocca il bottone per sceglierla.",
    button: "Scegli una nuova password",
    busy: "Apertura in corso",
    other:
      "Se continui, esci da questo account e scegli la password di quello della mail.",
  },
} as const;

/**
 * `/auth/confirm` for the confirmation links (#419) and for the link of the new
 * password (#461, button posts to `/auth/recupero`). Opening the link does not
 * use it: the button posts it. Works without scripts (native submit); with
 * scripts the button shows the loading state and ignores a second tap.
 */
export function ConfirmLinkScreen({
  tokenHash,
  type,
  next,
  current,
}: ConfirmLinkProps) {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const recovery = type === "recovery";
  const copy = recovery ? COPY.recovery : COPY.confirm;

  // Page restored from the cache with the back button: no stuck loading state.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        busy.current = false;
        setPending(false);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (busy.current) {
      event.preventDefault();
      return;
    }
    // The native submit goes on: only the button changes.
    busy.current = true;
    setPending(true);
  }

  return (
    <main>
      <AccessFrame phrase={recovery ? ALMOST_PHRASE : HOME_PHRASE}>
        <Icon name="mail" size="xl" className="accesso-icona" />
        <h1 className="accesso-titolo accesso-titolo--icona t-titolo-pagina">
          {copy.title}
        </h1>
        <p className="accesso-testo accesso-testo--vista">{copy.lead}</p>
        <form
          method="post"
          action={copy.action}
          id={copy.id}
          className="accesso-modulo__campi"
          onSubmit={handleSubmit}
        >
          {/* Data of the link, not written by the person: they need a name. */}
          <input type="hidden" name="token_hash" value={tokenHash} />
          <input type="hidden" name="type" value={type} />
          {next && !recovery ? (
            <input type="hidden" name="next" value={next} />
          ) : null}
          {current ? (
            <div className="accesso-blocco">
              <Alert variant="info" icon="user-round">
                In questo browser sei dentro con{" "}
                <b className="accesso-mail">{current.email}</b>. {copy.other}
              </Alert>
            </div>
          ) : null}
          <Button
            variant="primary"
            type="submit"
            full
            loading={pending}
            className="accesso-invio"
          >
            {pending ? copy.busy : copy.button}
          </Button>
          {current ? (
            <p className="accesso-torna">
              <Button
                variant="link"
                href={current.destination}
                inactive={pending}
              >
                Resta con questo account
              </Button>
            </p>
          ) : null}
        </form>
      </AccessFrame>
    </main>
  );
}
