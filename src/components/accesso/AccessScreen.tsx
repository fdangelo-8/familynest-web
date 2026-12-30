"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { AccessFrame } from "@/components/ui/AccessFrame/AccessFrame";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { ConsentGroup } from "@/components/ui/ConsentGroup/ConsentGroup";
import { FieldGroup, TextField } from "@/components/ui/Field/Field";
import { IconButton } from "@/components/ui/IconButton/IconButton";
import { LegalLine } from "@/components/ui/LegalLine/LegalLine";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import {
  accessErrorText,
  PROVIDER_NAME,
  startOAuthSignIn,
  type AccessError,
  type Provider,
} from "@/lib/auth/oauth";
import {
  endAccessEntrance,
  isAccessEntranceRunning,
  startAccessEntrance,
  subscribeAccessEntrance,
} from "@/lib/access-entrance";
import { ACCESS_MAIL_KEY, markSharedDevice } from "@/lib/device-data";
import { t as format } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { createClient } from "@/lib/supabase/client";
import { BackToAccessFooter, CheckMailView } from "./CheckMailView";
import {
  callbackUrl,
  focusById,
  isComputerShape,
  isRateLimit,
  validateEmail,
} from "./fields";
import { forgetLinkAddress, rememberLinkAddress } from "./link-address";
import { LimitNotice, NetworkNotice } from "./Notices";
import { HOME_PHRASE } from "./phrases";

export type { AccessError, Provider };

const t = it.accessoA20;

const MAIL_ID = "accesso-mail-email";
const PASSWORD_ID = "accesso-mail-password";

type Outcome = "entered" | "limit" | "network" | "credentials" | "unconfirmed";
type Notice = "credentials" | "limit" | "network";

const subscribeNever = () => () => {};

/** Calls Supabase and says how it went (never throws). */
async function signIn(email: string, password: string): Promise<Outcome> {
  try {
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (!error) return "entered";
    if (error.code === "invalid_credentials") return "credentials";
    if (error.code === "email_not_confirmed") return "unconfirmed";
    return isRateLimit(error) ? "limit" : "network";
  } catch {
    return "network";
  }
}

/** A mail of confirmation again; 429 looks like success (CA-S3). */
async function resendConfirmation(email: string): Promise<"ok" | "network"> {
  try {
    const { error } = await createClient().auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: callbackUrl("conferma") },
    });
    if (error && !isRateLimit(error)) return "network";
    await rememberLinkAddress("conferma", email);
    return "ok";
  } catch {
    return "network";
  }
}

/** Error of Apple or Google, on top of the sheet. */
function ProviderNotice({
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
    // Arriving from the provider: the screen reader reads the error at once.
    if (focusOnMount) ref.current?.focus();
    // Only when the notice appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Alert
      variant={error.cancelled ? "info" : "errore"}
      role={error.cancelled ? "status" : "alert"}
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
 * `/accesso` (A20 #553): mail and password, Apple and Google. Mail and
 * password live only in this component's memory: never in the URL, never
 * stored. The password goes from the browser to Supabase, never through our
 * server.
 */
export function AccessScreen({
  initialError,
  accountDeleted = false,
}: {
  initialError: AccessError | null;
  /** Arriving from «Elimina l'account» (#38): a calm notice, not an error */
  accountDeleted?: boolean;
}) {
  const router = useRouter();
  // False in the page of the server and until the scripts take over.
  const ready = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  const [unconfirmed, setUnconfirmed] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [errors, setErrors] = useState<{
    email?: string | null;
    password?: string | null;
  }>({});
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sharedDevice, setSharedDevice] = useState(false);
  // Apple and Google: the error, where it comes from, the one that is loading.
  const [providerError, setProviderError] = useState<AccessError | null>(
    initialError,
  );
  const [fromServer, setFromServer] = useState(initialError !== null);
  const [loadingProvider, setLoadingProvider] = useState<Provider | null>(null);
  const [showDeleted, setShowDeleted] = useState(accountDeleted);
  // First time on this phone: the entrance. On a page loaded from the server
  // the script of the first frame has already started it.
  const entrance = useSyncExternalStore(
    subscribeAccessEntrance,
    isAccessEntranceRunning,
    () => false,
  );
  const [arrivedWithNotice] = useState(
    () => initialError !== null || accountDeleted,
  );
  // A page that opens with a notice has its head already folded: nothing
  // moves until the head has opened again (#1254, CA-10).
  const [foldedOnLoad, setFoldedOnLoad] = useState(arrivedWithNotice);
  const hasNotice = providerError !== null || notice !== null || showDeleted;

  // The head opens with no notice and no field in use.
  useEffect(() => {
    if (hasNotice) return;
    const frame = requestAnimationFrame(() => {
      if (!(document.activeElement instanceof HTMLInputElement)) {
        setFoldedOnLoad(false);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [hasNotice]);

  const busy = useRef(false);
  const arrivedWithError = useRef(initialError !== null);
  const onScreen = useRef(false);

  // Reached with a change of page: the entrance starts before the first paint.
  // Leaving the page ends it, so that it is not there on the way back.
  useLayoutEffect(() => {
    onScreen.current = true;
    startAccessEntrance(arrivedWithNotice);
    return () => {
      onScreen.current = false;
      // Not when React only runs the effect again on the same page.
      queueMicrotask(() => {
        if (!onScreen.current) endAccessEntrance();
      });
    };
  }, [arrivedWithNotice]);

  // On the computer the mail field starts with the focus, never when the page
  // opens with the error of a provider: that one has it.
  useEffect(() => {
    if (arrivedWithError.current) {
      arrivedWithError.current = false;
    } else if (!unconfirmed && isComputerShape()) {
      document.getElementById(MAIL_ID)?.focus();
    }
  }, [unconfirmed]);

  // Coming back from the provider with the browser's back button: the page
  // is restored from the cache, no button stays in loading.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        busy.current = false;
        setLoadingProvider(null);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // One notice at a time in the whole page: a new one replaces the old one.
  function clearNotices() {
    setNotice(null);
    setProviderError(null);
    setFromServer(false);
    setShowDeleted(false);
  }

  async function execute(address: string, secret: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    clearNotices();
    markSharedDevice(sharedDevice);
    const outcome = await signIn(address, secret);
    busy.current = false;

    if (outcome === "entered") {
      forgetLinkAddress();
      // The page for a signed-in person sends them to their destination
      // (consents, Nest, invitation or onboarding). The button stays in loading.
      router.replace("/accesso");
      return;
    }
    setPending(false);
    switch (outcome) {
      case "credentials":
        setPassword("");
        setShown(false);
        setNotice("credentials");
        focusById(PASSWORD_ID);
        break;
      case "unconfirmed":
        setUnconfirmed(true);
        break;
      default:
        setNotice(outcome);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const address = email.trim();
    setEmail(address);
    setShown(false);
    const mailError = validateEmail(address, t.mailEmptySignIn);
    const passwordError = mailError || password ? null : t.passwordEmptySignIn;
    setErrors({ email: mailError, password: passwordError });
    if (mailError) focusById(MAIL_ID);
    else if (passwordError) focusById(PASSWORD_ID);
    else void execute(address, password);
  }

  async function signInWith(provider: Provider) {
    if (busy.current) return;
    clearNotices();
    if (!navigator.onLine) {
      setProviderError({ provider, cancelled: false });
      return;
    }
    busy.current = true;
    setLoadingProvider(provider);
    markSharedDevice(sharedDevice);
    const result = await startOAuthSignIn(provider);
    // `started`: the browser is going to the provider's page, the loading state stays.
    if (result === "failed") {
      busy.current = false;
      setLoadingProvider(null);
      setProviderError({ provider, cancelled: false });
    }
  }

  function retryProvider() {
    if (providerError?.provider) void signInWith(providerError.provider);
    else clearNotices();
  }

  if (unconfirmed) {
    const toForm = () => {
      setUnconfirmed(false);
      setPassword("");
      setShown(false);
    };
    return (
      <CheckMailView
        phrase={HOME_PHRASE}
        title={t.confirmTitle}
        text={t.confirmText}
        email={email}
        back={
          <IconButton icon="arrow-left" aria-label={it.back} onClick={toForm} />
        }
        onResend={() => resendConfirmation(email)}
        resentText={t.resent}
        startWaiting={false}
        onChangeAddress={() => {
          toForm();
          focusById(MAIL_ID);
        }}
        footer={<BackToAccessFooter onClick={toForm} computerOnly />}
      />
    );
  }

  const providerBusy = loadingProvider !== null;
  const readOnly = pending || providerBusy;

  function providerButton(provider: Provider) {
    const loading = loadingProvider === provider;
    const name = { provider: PROVIDER_NAME[provider] };
    return (
      <Button
        variant="secondary"
        full
        brandMark={provider}
        loading={loading}
        disabled={!loading && (pending || providerBusy)}
        onClick={() => void signInWith(provider)}
      >
        {format(loading ? t.signingWith : t.continueWith, name)}
      </Button>
    );
  }

  let shownNotice = null;
  if (providerError) {
    shownNotice = (
      <ProviderNotice
        error={providerError}
        focusOnMount={fromServer}
        onRetry={retryProvider}
      />
    );
  } else if (notice === "credentials") {
    // The focus goes to the password: the notice does not take it.
    shownNotice = (
      <Alert variant="errore" role="alert">
        {t.credentials}
      </Alert>
    );
  } else if (notice === "limit") {
    shownNotice = <LimitNotice text={t.tooMany} />;
  } else if (notice === "network") {
    shownNotice = (
      <NetworkNotice
        text={t.signInFailed}
        onRetry={() => void execute(email.trim(), password)}
      />
    );
  } else if (showDeleted) {
    shownNotice = <Alert variant="ok">{t.accountDeleted}</Alert>;
  }

  return (
    <main tabIndex={-1}>
      <AccessFrame phrase={HOME_PHRASE} variant="entrata" animated={entrance}>
        <form
          method="post"
          action="/accesso/mail/invio"
          id="accesso-mail-modulo"
          className="accesso-modulo"
          // Without scripts nothing can hold the focus during a tap: the head
          // never folds, or the button would move away from the finger.
          data-attesa={ready ? undefined : ""}
          data-raccolta-ferma={foldedOnLoad ? "" : undefined}
          noValidate
          onSubmit={handleSubmit}
          // The last field loses the focus: the head opens.
          onBlur={(event) => {
            if (
              !hasNotice &&
              !(event.relatedTarget instanceof HTMLInputElement)
            ) {
              setFoldedOnLoad(false);
            }
          }}
          // A field in use keeps the focus while a control is pressed: on the
          // phone the head would open again and move the sheet under the finger,
          // and the tap would be lost.
          onMouseDown={(event) => {
            const target = event.target as Element;
            if (target.closest("button, a, label, input[type=checkbox]")) {
              event.preventDefault();
            }
          }}
        >
          <div className="accesso-solo-computer">
            <h1 className="accesso-titolo accesso-titolo--primo t-titolo-pagina">
              {t.enterTitle}
            </h1>
            <p className="accesso-testo">{t.enterLead}</p>
          </div>
          {shownNotice ? (
            <div className="accesso-avviso">{shownNotice}</div>
          ) : null}
          <FieldGroup className="accesso-campi">
            <TextField
              id={MAIL_ID}
              label={t.mail}
              type="email"
              autoComplete="username"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              readOnly={readOnly}
              onChange={(event) => setEmail(event.target.value)}
              error={errors.email ?? undefined}
            />
            <PasswordField
              id={PASSWORD_ID}
              label={t.password}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password ?? undefined}
              readOnly={readOnly}
              shown={shown}
              onShownChange={setShown}
            />
          </FieldGroup>
          {/* Also in the installed app (decision of 29/12, #1192). */}
          <div className="accesso-solo-telefono accesso-condiviso">
            <ConsentGroup
              items={[
                {
                  id: "accesso-telefono-condiviso",
                  checked: sharedDevice,
                  onChange: setSharedDevice,
                  title: it.accesso.sharedDevice,
                  note: it.accesso.sharedDeviceNote,
                  disabled: readOnly,
                },
              ]}
            />
          </div>
          <div className="accesso-dimenticata">
            <Button
              variant="link"
              href="/accesso/password-dimenticata"
              onClick={() => {
                // Carried to the next page, never in the address.
                try {
                  const address = email.trim();
                  if (address) {
                    window.sessionStorage.setItem(ACCESS_MAIL_KEY, address);
                  }
                } catch {
                  // No storage: the field starts empty.
                }
              }}
            >
              {t.forgot}
            </Button>
          </div>
          <Button
            variant="primary"
            type="submit"
            full
            loading={pending}
            disabled={providerBusy}
            className="accesso-entra"
          >
            {pending ? t.entering : t.enter}
          </Button>
          <p className="oppure accesso-oppure">{t.or}</p>
          <div className="accesso-fornitori">
            {providerButton("apple")}
            {providerButton("google")}
          </div>
          <div className="accesso-uscite accesso-solo-telefono">
            <p>
              {t.firstTime}{" "}
              <Link className="accesso-uscita" href="/accesso/crea-account">
                {t.createAccount}
              </Link>
            </p>
            <p>
              {t.invited}{" "}
              <Link
                className="accesso-uscita accesso-uscita--riga"
                href="/invito"
              >
                {t.openInvite}
              </Link>
            </p>
          </div>
          <LegalLine className="accesso-legale" />
          <p className="accesso-nuovo accesso-solo-computer">
            {t.noAccount}{" "}
            <Link className="accesso-uscita" href="/accesso/crea-account">
              {t.createOne}
            </Link>
          </p>
        </form>
      </AccessFrame>
    </main>
  );
}
