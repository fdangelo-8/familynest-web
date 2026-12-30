"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FocusEvent,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { TextField } from "@/components/ui/Field/Field";
import type { IconName } from "@/components/ui/Icon/Icon";
import { List, ListRow, ValueRow } from "@/components/ui/List/List";
import { PasswordField } from "@/components/ui/PasswordField/PasswordField";
import { Sheet } from "@/components/ui/Sheet/Sheet";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { brandRich, brandText, messages } from "@/lib/brand";
import {
  isAppleEmail,
  normalizeAppPassword,
} from "@/lib/calendar-sync/app-password";
import { PROVIDER_NAME } from "./model";
import { announceLinked, bold } from "./notices";

const texts = messages.calendariCollegati;
const icloud = texts.icloud;

const ACTION = "/calendari-collegati/collega/icloud";

/** A link that worked. The mail is the one the adult typed, never the server's. */
export type ICloudResult =
  | { outcome: "linked"; accountId: string; email: string }
  | { outcome: "relinked" | "already_linked"; email: string };

type FieldErrors = { email?: string; password?: string };

/** Where the focus goes after an answer (a new object asks again). */
type FocusRequest = { to: "email" | "password" | "alert" };

/** What the server said, turned into the sentence of the sheet. */
function problemOf(outcome: unknown, retryAt: unknown): ReactNode {
  switch (outcome) {
    case "refused":
      return icloud.refused;
    case "unavailable":
      return icloud.unavailable;
    case "too_many":
      return brandText(icloud.tooMany, { time: String(retryAt) });
    case "limit":
      return texts.limit;
    case "not_configured":
      return brandText(texts.notConfigured);
    default:
      return brandRich(texts.failed, bold, { provider: PROVIDER_NAME.icloud });
  }
}

/** The field with the focus stays visible above the foot (keyboard open). */
function keepVisible(event: FocusEvent<HTMLElement>) {
  event.target.scrollIntoView({ block: "nearest" });
}

/**
 * «Collega iCloud» / «Ricollega iCloud» (#36): Apple has no consent page, so
 * the mail and an app password are typed here and sent in the body of a POST.
 * The fields have no `name`: sent before the page is ready, the form is empty.
 * The password is emptied after every answer and when the sheet goes away.
 */
export function ICloudSheet({
  online,
  reconnectEmail,
  destination = "page",
  onClose,
}: {
  online: boolean;
  /** «Ricollega»: the mail of the account, written and not to be changed */
  reconnectEmail?: string;
  destination?: "page" | "onboarding";
  /** `null`: closed without linking */
  onClose: (result: ICloudResult | null) => void;
}) {
  const router = useRouter();
  const baseId = useId();
  const formId = `${baseId}-modulo`;
  const emailId = `${baseId}-mail`;
  const beforeId = `${baseId}-prima`;
  const stepsId = `${baseId}-passi`;
  const helpId = `${baseId}-aiuto`;
  const alertId = `${baseId}-avviso`;
  const offlineId = `${baseId}-offline`;
  const reconnect = reconnectEmail !== undefined;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<{
    text: ReactNode;
    /** The password was refused: the field is described by the notice */
    refused: boolean;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const inFlight = useRef(false);
  const result = useRef<ICloudResult | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  // The sheet puts the focus on its title: here it goes on the first field to
  // fill in (this effect runs after the one of the sheet).
  useEffect(() => {
    if (reconnect) passwordRef.current?.focus();
    else document.getElementById(emailId)?.focus();
  }, [reconnect, emailId]);

  // Also when the page is only hidden (kept by the router): nothing stays.
  useEffect(
    () => () => {
      setPassword("");
      setShown(false);
    },
    [],
  );

  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.to === "email") {
      document.getElementById(emailId)?.focus();
    } else if (focusRequest.to === "password") {
      passwordRef.current?.focus();
    } else {
      alertRef.current?.focus();
    }
  }, [focusRequest, emailId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !online) return;

    const mail = reconnectEmail ?? isAppleEmail(email);
    const appPassword = normalizeAppPassword(password);
    const found: FieldErrors = {
      email: mail
        ? undefined
        : email.trim() === ""
          ? icloud.emailMissing
          : icloud.emailInvalid,
      password: appPassword
        ? undefined
        : password.trim() === ""
          ? icloud.passwordMissing
          : icloud.passwordInvalid,
    };
    setErrors(found);
    if (!mail || !appPassword) {
      setFocusRequest({ to: found.email ? "email" : "password" });
      return;
    }

    inFlight.current = true;
    setSending(true);
    setProblem(null);

    let status = 0;
    let body: {
      outcome?: unknown;
      accountId?: unknown;
      retryAt?: unknown;
      fields?: unknown;
    } | null = null;
    try {
      const response = await fetch(
        destination === "onboarding"
          ? `${ACTION}?destination=onboarding`
          : ACTION,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: mail, password: appPassword }),
          cache: "no-store",
        },
      );
      status = response.status;
      body = await response.json().catch(() => null);
    } catch {
      // No answer at all: the status stays 0, the network.
    }

    setPassword("");
    setShown(false);

    if (status === 401) {
      router.push("/accesso");
      return;
    }
    const outcome = body?.outcome;
    if (
      outcome === "linked" &&
      typeof body?.accountId === "string" &&
      status === 200
    ) {
      result.current = { outcome, accountId: body.accountId, email: mail };
      setDone(true);
      return;
    }
    if (outcome === "relinked" || outcome === "already_linked") {
      result.current = { outcome, email: mail };
      setDone(true);
      return;
    }

    inFlight.current = false;
    setSending(false);
    if (outcome === "invalid") {
      const fields = Array.isArray(body?.fields) ? body.fields : [];
      // «Ricollega» has no mail field: a mail refused there has no place to
      // be told, so the notice of the sheet takes it (below).
      const wrongEmail = !reconnect && fields.includes("email");
      const wrongPassword = fields.includes("password");
      if (wrongEmail || wrongPassword) {
        setErrors({
          email: wrongEmail ? icloud.emailInvalid : undefined,
          password: wrongPassword ? icloud.passwordInvalid : undefined,
        });
        setFocusRequest({ to: wrongEmail ? "email" : "password" });
        return;
      }
    }
    setProblem({
      text:
        status === 0 ? icloud.networkError : problemOf(outcome, body?.retryAt),
      refused: outcome === "refused",
    });
    setFocusRequest({ to: outcome === "refused" ? "password" : "alert" });
  }

  const before: ReadonlyArray<[IconName, string, string]> = [
    ["eye", icloud.beforeReadTitle, icloud.beforeReadText],
    ["eye-off", icloud.beforeNotReadTitle, icloud.beforeNotReadText],
    ["lock", icloud.beforePasswordTitle, icloud.beforePasswordText],
    ["link", icloud.beforeUnlinkTitle, icloud.beforeUnlinkText],
  ];
  const steps: ReadonlyArray<[IconName, string, string]> = [
    ["external-link", icloud.stepOpenTitle, icloud.stepOpenText],
    ["key-round", icloud.stepCreateTitle, brandText(icloud.stepCreateText)],
    ["copy", icloud.stepCopyTitle, icloud.stepCopyText],
  ];
  const title = reconnect ? icloud.reconnect : icloud.connect;
  const passwordDescription = [
    errors.password ? null : helpId,
    problem?.refused ? alertId : null,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Sheet
      open
      tall
      titleSize="pagina"
      layout="finestra-media"
      locked={sending}
      closeRequested={done}
      title={title}
      onClose={() => onClose(result.current)}
      footer={
        <div className="collegati__piede">
          <Button
            type="submit"
            form={formId}
            full
            loading={sending}
            inactive={!online}
            aria-describedby={online ? undefined : offlineId}
          >
            {title}
          </Button>
          {online ? null : (
            <p className="collegati__password" id={offlineId}>
              {icloud.offline}
            </p>
          )}
        </div>
      }
    >
      {/* The form takes no room of its own: the body lays out what is inside. */}
      <form
        id={formId}
        className="modulo-foglio"
        method="post"
        action={ACTION}
        noValidate
        onSubmit={(event) => void submit(event)}
      >
        <p className="collegati__frase">{brandText(icloud.sheetText)}</p>
        {reconnect ? null : (
          <>
            <p className="titoletto-gruppo collegati__titoletto" id={beforeId}>
              {icloud.beforeLabel}
            </p>
            <List flush lines={false} aria-labelledby={beforeId}>
              {before.map(([icon, rowTitle, text]) => (
                <ListRow key={icon} icon={icon} title={rowTitle} text={text} />
              ))}
            </List>
          </>
        )}
        <p className="titoletto-gruppo collegati__titoletto" id={stepsId}>
          {icloud.stepsLabel}
        </p>
        <List flush lines={false} ordered aria-labelledby={stepsId}>
          {steps.map(([icon, rowTitle, text]) => (
            <ListRow key={icon} icon={icon} title={rowTitle} text={text} />
          ))}
        </List>
        <div>
          <a
            className="btn-link"
            href={icloud.guideUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={sending || undefined}
            onClick={sending ? (event) => event.preventDefault() : undefined}
          >
            {icloud.guide}
            <VisuallyHidden>{icloud.newTab}</VisuallyHidden>
          </a>
        </div>
        {reconnect ? (
          <List flush lines={false}>
            <ValueRow label={icloud.emailLabel} value={reconnectEmail} />
          </List>
        ) : (
          <div className="collegati__scelta">
            <TextField
              id={emailId}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              maxLength={254}
              label={icloud.emailLabel}
              help={icloud.emailHelp}
              error={errors.email}
              readOnly={sending}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onFocus={keepVisible}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                passwordRef.current?.focus();
              }}
            />
          </div>
        )}
        {/* Field and hint together: `PasswordField` has its own `.campo`. */}
        <div className="campo-gruppo">
          <PasswordField
            inputRef={passwordRef}
            autoComplete="off"
            enterKeyHint="go"
            label={icloud.passwordLabel}
            error={errors.password}
            readOnly={sending}
            value={password}
            shown={shown}
            onShownChange={(next) => {
              if (!sending) setShown(next);
            }}
            onChange={(event) => setPassword(event.target.value)}
            onFocus={keepVisible}
            aria-describedby={passwordDescription || undefined}
          />
          {errors.password ? null : (
            <p className="campo__aiuto" id={helpId}>
              {icloud.passwordHelp}
            </p>
          )}
        </div>
        {problem ? (
          <div id={alertId}>
            <Alert
              variant="errore"
              icon="triangle-alert"
              role="alert"
              alertRef={alertRef}
              tabIndex={-1}
            >
              {problem.text}
            </Alert>
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}

/**
 * What happens after the sheet closed with a success: a new account has its own
 * page (the toast is told there); otherwise the page stays, with a toast.
 */
export function useICloudResult(headingRef: RefObject<HTMLElement | null>) {
  const router = useRouter();
  const { showToast } = useToast();
  const [, startTransition] = useTransition();
  return (result: ICloudResult) => {
    if (result.outcome === "linked") {
      announceLinked(result.accountId);
      startTransition(() => {
        router.push(`/calendari-collegati/account/${result.accountId}`);
        router.refresh();
      });
      return;
    }
    showToast({
      lead: result.email,
      text:
        result.outcome === "relinked"
          ? texts.toastRelinked
          : texts.toastAlready,
      withoutNav: true,
    });
    // After the sheet has given the focus back: its opener may be gone.
    window.setTimeout(() => headingRef.current?.focus(), 0);
    startTransition(() => router.refresh());
  };
}
