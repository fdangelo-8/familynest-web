"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { prepareInvitation } from "@/app/(app)/nest/actions";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { TextField } from "@/components/ui/Field/Field";
import { Sheet, SheetFooter } from "@/components/ui/Sheet/Sheet";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { brandText } from "@/lib/brand";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { buildInviteLink } from "@/lib/invitations";
import { copyWhenReady, shareOrCopy } from "@/lib/share";
import { CALENDAR_PATH, invitePath, READY_PATH } from "./invite-routes";
import { invitePhrase } from "./invite-texts";
import { BackArrow, StepFooter, StepFrame, StepHeading } from "./StepFrame";

const text = it.onboarding;

/** Names longer than this make the button shorter, so it stays on one line. */
const LONG_NAME = 15;
const MESSAGE_MAX = 280;

type Failure = "network" | "server" | "copy";
type Action = "copy" | "share";

type Prepared = Awaited<ReturnType<typeof prepareInvitation>>;

export type InviteProps = {
  /** Id of the adult without account, to create the invitation on request */
  memberId: string;
  /** Name of the adult shown */
  name: string;
  /** Position of the adult (1 = first) */
  position: number;
  /** True when another adult comes after this one */
  hasNext: boolean;
};

function failureText(failure: Failure, name: string): string {
  if (failure === "copy") return text.invite.copyFailed;
  return t(
    failure === "network"
      ? text.invite.failedNetwork
      : text.invite.failedServer,
    { name },
  );
}

/**
 * Step 4 of the first start (A21 #554 §6): one adult at a time. The invitation
 * is created only by «Condividi» or «Copia il link»; the message is never
 * saved and the token is never shown, nor put in an address or a log.
 */
export function InviteStep({ memberId, name, position, hasNext }: InviteProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [going, setGoing] = useState(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [message, setMessage] = useState<string>(text.invite.messageDefault);
  const [busy, setBusy] = useState<Action | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  // The invitation exists: «Continua» takes the place of «Manda il link».
  const [sent, setSent] = useState(false);
  const token = useRef<string | null>(null);
  const running = useRef(false);
  const focusContinue = useRef(false);
  const continueRef = useRef<HTMLButtonElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const sendLabel =
    Array.from(name).length > LONG_NAME
      ? text.invite.sendShort
      : t(text.invite.send, { name });
  const nextHref = hasNext ? invitePath(position + 1) : READY_PATH;

  // The next adult: the heading takes the focus so a screen reader reads it.
  useEffect(() => {
    if (position <= 1) return;
    window.scrollTo(0, 0);
    headingRef.current?.focus();
  }, [position]);

  useEffect(() => {
    if (failure) alertRef.current?.focus();
  }, [failure]);

  // After the sheet, the focus goes to «Continua» when the invitation exists.
  useEffect(() => {
    if (open || !sent || !focusContinue.current) return;
    focusContinue.current = false;
    continueRef.current?.focus();
  }, [open, sent]);

  async function prepare(): Promise<Prepared> {
    if (token.current) return { ok: true, token: token.current };
    try {
      const result = await prepareInvitation(memberId);
      if (result.ok) token.current = result.token;
      return result;
    } catch {
      return { ok: false, reason: "network" };
    }
  }

  const linkOf = (value: string) =>
    buildInviteLink(window.location.origin, value);

  /** The invitation exists: the page moves on to «Continua». */
  function invited() {
    focusContinue.current = true;
    setSent(true);
  }

  function finish() {
    if (open) setClosing(true);
    else invited();
  }

  function onClosed() {
    setOpen(false);
    setClosing(false);
    setFailure(null);
    if (token.current) invited();
  }

  function begin(action: Action): boolean {
    if (running.current) return false;
    running.current = true;
    setBusy(action);
    setFailure(null);
    return true;
  }

  function end() {
    running.current = false;
    setBusy(null);
  }

  async function copy() {
    if (!begin("copy")) return;
    const prepared = prepare();
    // Started during the tap: Safari allows the clipboard only there.
    const link = prepared.then((result) => {
      if (!result.ok) throw new Error("invitation not ready");
      return linkOf(result.token);
    });
    link.catch(() => undefined);
    const copying = copyWhenReady(link);
    const result = await prepared;
    const copied = result.ok && (await copying);
    end();
    if (!result.ok) return setFailure(result.reason);
    if (!copied) return setFailure("copy");
    showToast({ text: t(text.invite.copied, { name }) });
    finish();
  }

  async function share() {
    if (!begin("share")) return;
    const result = await prepare();
    if (!result.ok) {
      end();
      return setFailure(result.reason);
    }
    const outcome = await shareOrCopy(linkOf(result.token), message);
    end();
    if (outcome === "failed") return setFailure("copy");
    if (outcome === "copied") {
      showToast({ text: t(text.invite.copied, { name }) });
    }
    finish();
  }

  function goOn() {
    if (going) return;
    setGoing(true);
    router.push(nextHref);
  }

  function openSheet() {
    setFailure(null);
    setOpen(true);
  }

  const alert = failure ? (
    <Alert
      variant="errore"
      icon={failure === "network" ? "wifi-off" : "circle-alert"}
      alertRef={alertRef}
      tabIndex={-1}
    >
      {failureText(failure, name)}
    </Alert>
  ) : null;

  const full = message.length >= MESSAGE_MAX;

  return (
    <StepFrame
      phrase={invitePhrase()}
      current={4}
      total={4}
      invite
      back={<BackArrow href={CALENDAR_PATH} />}
    >
      <StepHeading
        above={text.invite.above}
        title={t(text.invite.title, { name })}
        text={t(text.invite.text, { name })}
        note={text.invite.validity}
        titleRef={headingRef}
      />
      <div className="passo-avvio__contenuto passo-avvio__solo-computer passo-avvio__azioni-invito">
        {open ? null : alert}
        <Button
          variant={sent ? "secondary" : "primary"}
          full
          disabled={going}
          onClick={openSheet}
        >
          {sent ? text.invite.sendAgain : sendLabel}
        </Button>
        {sent ? null : (
          <>
            <Button
              variant="secondary"
              icon="link"
              full
              loading={!open && busy === "copy"}
              inactive={busy !== null}
              onClick={() => void copy()}
            >
              {text.invite.copy}
            </Button>
            <p className="passo-avvio__piccolo">
              {brandText(text.invite.others)}
            </p>
          </>
        )}
      </div>

      <StepFooter>
        <Button
          variant="secondary"
          small
          href={CALENDAR_PATH}
          className="passo-avvio__solo-computer"
        >
          {text.back}
        </Button>
        {sent ? (
          <>
            <Button
              small
              buttonRef={continueRef}
              loading={going}
              onClick={goOn}
              className="passo-avvio__principale"
            >
              {text.next}
            </Button>
            <Button
              variant="link"
              className="passo-avvio__solo-telefono"
              inactive={going}
              onClick={openSheet}
            >
              {text.invite.sendAgain}
            </Button>
          </>
        ) : (
          <>
            <Button
              small
              inactive={going}
              onClick={openSheet}
              className="passo-avvio__solo-telefono"
            >
              {sendLabel}
            </Button>
            <Button
              variant="link"
              className="passo-avvio__solo-telefono"
              loading={going}
              onClick={goOn}
            >
              {text.invite.later}
            </Button>
            <Button
              small
              loading={going}
              onClick={goOn}
              className="passo-avvio__principale passo-avvio__solo-computer"
            >
              {text.invite.later}
            </Button>
          </>
        )}
      </StepFooter>

      <Sheet
        open={open}
        onClose={onClosed}
        closeRequested={closing}
        title={t(text.invite.send, { name })}
        layout="finestra-media"
        footer={
          <SheetFooter
            onCancel={() => void copy()}
            cancelLabel={text.invite.copy}
            cancelLoading={busy === "copy"}
            cancelInactive={busy !== null}
            action={{
              label: text.invite.share,
              icon: "share",
              loading: busy === "share",
              inactive: busy === "copy",
              onClick: () => void share(),
            }}
          />
        }
      >
        {alert}
        <TextField
          multiline
          className="campo-messaggio"
          label={text.invite.messageLabel}
          value={message}
          maxLength={MESSAGE_MAX}
          onChange={(event) =>
            setMessage(event.target.value.slice(0, MESSAGE_MAX))
          }
          // The cursor starts at the end of the words already written.
          onFocus={(event) => {
            const box = event.currentTarget;
            box.setSelectionRange(box.value.length, box.value.length);
          }}
          help={full ? text.invite.messageFull : text.invite.messageNote}
          inside={
            <span className="campo-messaggio__link" aria-hidden="true">
              {text.invite.linkSign}
            </span>
          }
        />
      </Sheet>
    </StepFrame>
  );
}
