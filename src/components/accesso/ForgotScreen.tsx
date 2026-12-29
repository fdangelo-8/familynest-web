"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { TextField } from "@/components/ui/Field/Field";
import { ACCESS_MAIL_KEY } from "@/lib/device-data";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import { BackToAccessFooter, CheckMailView } from "./CheckMailView";
import { callbackUrl, focusById, isRateLimit, validateEmail } from "./fields";
import { rememberLinkAddress } from "./link-address";
import { NetworkNotice } from "./Notices";
import { BackLink } from "./parts";
import { LOST_PHRASE } from "./phrases";

const t = it.accessoA20;
const MAIL_ID = "accesso-password-email";

/** `ok` also covers 429: the screen must not tell which mails have an account. */
async function requestLink(email: string): Promise<"ok" | "network"> {
  try {
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: callbackUrl("password"),
    });
    if (error && !isRateLimit(error)) return "network";
    // #556 §4.3: remembered for «Mandami un link nuovo».
    await rememberLinkAddress("password", email);
    return "ok";
  } catch {
    return "network";
  }
}

/**
 * `/accesso/password-dimenticata`: the address, then «Guarda la posta». The
 * answer is the same for mails with and without an account. The address typed
 * on the sign-in page arrives through `sessionStorage`, never in the URL.
 */
export function ForgotScreen({
  linkNeeded = false,
}: {
  /** The person was sent here because only a link of the mail lets them go on */
  linkNeeded?: boolean;
}) {
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    try {
      const carried = window.sessionStorage.getItem(ACCESS_MAIL_KEY);
      window.sessionStorage.removeItem(ACCESS_MAIL_KEY);
      // Read once, after the page is up: the server does not know it.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (carried) setEmail(carried);
    } catch {
      // No storage: the field starts empty.
    }
    document.getElementById(MAIL_ID)?.focus();
  }, []);

  async function send(address: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFailed(false);
    const outcome = await requestLink(address);
    busy.current = false;
    setPending(false);
    if (outcome === "network") setFailed(true);
    else setSent(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const address = email.trim();
    setEmail(address);
    const problem = validateEmail(address, t.mailEmptyLink);
    setError(problem);
    if (problem) focusById(MAIL_ID);
    else void send(address);
  }

  if (sent) {
    return (
      <CheckMailView
        phrase={LOST_PHRASE}
        title={t.checkTitle}
        text={t.checkText}
        email={email}
        back={<BackLink />}
        onResend={() => requestLink(email)}
        resentText={t.linkResent}
        startWaiting
        footer={<BackToAccessFooter />}
      />
    );
  }

  return (
    <main tabIndex={-1}>
      <AccessFrame phrase={LOST_PHRASE} back={<BackLink />}>
        <form
          method="post"
          action="/accesso/password-dimenticata/invio"
          className="accesso-modulo"
          noValidate
          onSubmit={handleSubmit}
        >
          <h1 className="accesso-titolo t-titolo-pagina">{t.forgotTitle}</h1>
          <p className="accesso-testo">{t.forgotLead}</p>
          {linkNeeded && !failed ? (
            <div className="accesso-blocco">
              <Alert variant="info">{t.linkNeeded}</Alert>
            </div>
          ) : null}
          {failed ? (
            <div className="accesso-blocco">
              <NetworkNotice
                text={t.linkFailed}
                onRetry={() => void send(email.trim())}
              />
            </div>
          ) : null}
          <TextField
            id={MAIL_ID}
            className="accesso-campo"
            label={t.mail}
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            readOnly={pending}
            onChange={(event) => setEmail(event.target.value)}
            error={error ?? undefined}
          />
          <Button
            type="submit"
            full
            loading={pending}
            className="accesso-invio"
          >
            {pending ? t.sendingLink : t.sendLink}
          </Button>
          <p className="accesso-torna accesso-torna--largo accesso-solo-computer">
            <Button variant="link" href="/accesso">
              {t.toAccess}
            </Button>
          </p>
        </form>
      </AccessFrame>
    </main>
  );
}
