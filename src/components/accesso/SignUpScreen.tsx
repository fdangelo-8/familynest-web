"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Button } from "@/components/ui/Button/Button";
import { ConsentGroup } from "@/components/ui/ConsentGroup/ConsentGroup";
import { FieldGroup, TextField } from "@/components/ui/Field/Field";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import { BackToAccessFooter, CheckMailView } from "./CheckMailView";
import {
  consentItems,
  NO_CONSENTS,
  type ConsentChoices,
  type LegalVersions,
} from "./consents";
import {
  callbackUrl,
  focusById,
  isRateLimit,
  validateEmail,
  validateNewPassword,
} from "./fields";
import { rememberLinkAddress } from "./link-address";
import { NetworkNotice } from "./Notices";
import { BackLink } from "./parts";
import { HOME_PHRASE } from "./phrases";

const t = it.accessoA20;

const NAME_ID = "accesso-nome";
const MAIL_ID = "accesso-nuovo-mail";
const PASSWORD_ID = "accesso-nuovo-password";
const HINT_ID = "accesso-nuovo-password-aiuto";
const BLOCKED_ID = "accesso-crea-motivo";
const NAME_MAX = 100;

type Outcome = "entered" | "sent" | "weak" | "network";

async function register(
  name: string,
  email: string,
  password: string,
  choices: ConsentChoices,
  versions: LegalVersions,
): Promise<Outcome> {
  try {
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: callbackUrl("conferma"),
        data: {
          name,
          consents: {
            terms_version_id: versions.terms,
            privacy_version_id: versions.privacy,
            adult: choices.adult,
            product_news: choices.news,
          },
        },
      },
    });
    if (!error) return data.session ? "entered" : "sent";
    if (error.code === "weak_password") return "weak";
    // A mail already registered, or limited, looks like a new one (CA-S3).
    if (error.code === "user_already_exists" || isRateLimit(error)) {
      return "sent";
    }
    return "network";
  } catch {
    return "network";
  }
}

async function resendConfirmation(email: string): Promise<"ok" | "network"> {
  try {
    const { error } = await createClient().auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: callbackUrl("conferma") },
    });
    return !error || isRateLimit(error) ? "ok" : "network";
  } catch {
    return "network";
  }
}

type Errors = { name?: string; email?: string; password?: string };

/**
 * `/accesso/crea-account` (A20 #553): name, mail, password and the consents,
 * then «Conferma la tua mail» on the same address. Nothing typed here is kept
 * outside the memory of the page.
 */
export function SignUpScreen({ versions }: { versions: LegalVersions }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [choices, setChoices] = useState(NO_CONSENTS);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  async function send() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setFailed(false);
    const address = email.trim();
    const outcome = await register(
      name.trim(),
      address,
      password,
      choices,
      versions,
    );
    if (outcome === "sent") await rememberLinkAddress("conferma", address);
    busy.current = false;
    if (outcome === "entered") {
      router.replace("/accesso");
      return;
    }
    setPending(false);
    if (outcome === "sent") setSent(true);
    else if (outcome === "network") setFailed(true);
    else {
      setErrors({ password: t.passwordWeak });
      focusById(PASSWORD_ID);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !choices.terms || !choices.adult) return;
    const trimmedName = name.trim();
    const address = email.trim();
    setName(trimmedName);
    setEmail(address);
    setShown(false);
    // One error at a time, the one of the first wrong field.
    const nameError =
      !trimmedName || trimmedName.length > NAME_MAX ? t.nameEmpty : null;
    const mailError = nameError
      ? null
      : validateEmail(address, t.mailEmptySignUp);
    const passwordError =
      nameError || mailError
        ? null
        : validateNewPassword(password, t.passwordEmptySignUp);
    setErrors({
      name: nameError ?? undefined,
      email: mailError ?? undefined,
      password: passwordError ?? undefined,
    });
    if (nameError) focusById(NAME_ID);
    else if (mailError) focusById(MAIL_ID);
    else if (passwordError) focusById(PASSWORD_ID);
    else void send();
  }

  if (sent) {
    return (
      <CheckMailView
        phrase={HOME_PHRASE}
        title={t.confirmTitle}
        text={t.confirmText}
        email={email.trim()}
        back={<BackLink />}
        onResend={() => resendConfirmation(email.trim())}
        resentText={t.resent}
        startWaiting
        onChangeAddress={() => {
          setSent(false);
          setPassword("");
          setShown(false);
          setErrors({});
          focusById(MAIL_ID);
        }}
        footer={<BackToAccessFooter computerOnly />}
      />
    );
  }

  const blocked = !choices.terms || !choices.adult;

  return (
    <main>
      <AccessFrame phrase={HOME_PHRASE} back={<BackLink />}>
        <form
          method="post"
          action="/accesso/mail/invio"
          className="accesso-modulo"
          noValidate
          onSubmit={handleSubmit}
        >
          <h1 className="accesso-titolo t-titolo-pagina">{t.signUpTitle}</h1>
          <p className="accesso-testo">{t.signUpLead}</p>
          {failed ? (
            <div className="accesso-blocco">
              <NetworkNotice
                text={t.signUpFailed}
                onRetry={() => void send()}
              />
            </div>
          ) : null}
          <FieldGroup className="accesso-blocco">
            <TextField
              id={NAME_ID}
              label={t.name}
              autoComplete="given-name"
              maxLength={NAME_MAX}
              value={name}
              readOnly={pending}
              onChange={(event) => setName(event.target.value)}
              error={errors.name}
            />
            <TextField
              id={MAIL_ID}
              label={t.mail}
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              readOnly={pending}
              onChange={(event) => setEmail(event.target.value)}
              error={errors.email}
            />
            <PasswordField
              id={PASSWORD_ID}
              label={t.password}
              autoComplete="new-password"
              value={password}
              readOnly={pending}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password}
              aria-describedby={errors.password ? undefined : HINT_ID}
              shown={shown}
              onShownChange={setShown}
            />
          </FieldGroup>
          {errors.password ? null : (
            <p className="campo__aiuto accesso-aiuto" id={HINT_ID}>
              {t.passwordHint}
            </p>
          )}
          <ConsentGroup
            className="accesso-consensi"
            legend={it.accesso.consentsLegend}
            items={consentItems(choices, setChoices)}
          />
          <div className="accesso-pagina__piede accesso-pagina__piede--filo">
            <Button
              type="submit"
              full
              loading={pending}
              disabled={blocked}
              aria-describedby={blocked ? BLOCKED_ID : undefined}
            >
              {pending ? t.signingUp : t.signUp}
            </Button>
            {blocked ? (
              <VisuallyHidden>
                <span id={BLOCKED_ID}>{t.signUpBlocked}</span>
              </VisuallyHidden>
            ) : null}
            <p className="accesso-torna accesso-solo-computer">
              <Button variant="link" href="/accesso">
                {t.toAccess}
              </Button>
            </p>
          </div>
        </form>
      </AccessFrame>
    </main>
  );
}
