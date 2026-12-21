"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { inviteAdult, prepareInvitation } from "@/app/(app)/nest/actions";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import {
  ColorChoice,
  firstFreeColor,
  type ChoosableColor,
  type TakenColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { TextField } from "@/components/ui/Field/Field";
import { Icon } from "@/components/ui/Icon/Icon";
import { List, ListRow } from "@/components/ui/List/List";
import { Sheet, SheetFooterGroups } from "@/components/ui/Sheet/Sheet";
import { Tag } from "@/components/ui/Tag/Tag";
import { useToast } from "@/components/ui/Toast/ToastProvider";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { HOUSEHOLD_FULL_MESSAGE } from "@/lib/household-limits";
import { t } from "@/lib/i18n";
import { buildInviteLink } from "@/lib/invitations";
import {
  MEMBER_COLOR_TAKEN_ERROR,
  MEMBER_NAME_ERROR,
  MEMBER_NAME_MAX_LENGTH,
} from "@/lib/member-texts";
import { it } from "./messages/it";
import { defaultMessage, MESSAGE_MAX_LENGTH } from "./model";

type Failure = "network" | "server" | "full";

type Invitation = { memberId: string; name: string; token: string };

/** Writes the link in the clipboard and says it in a toast. */
export async function copyInviteLink(
  token: string,
  name: string,
  showToast: ReturnType<typeof useToast>["showToast"],
): Promise<void> {
  try {
    await navigator.clipboard.writeText(
      buildInviteLink(window.location.origin, token),
    );
    showToast({
      text: t(it.linkCopied, { name }),
      icon: null,
      withoutNav: true,
    });
  } catch {
    showToast({ text: it.linkNotCopied, icon: null, withoutNav: true });
  }
}

/**
 * «Chi vuoi invitare?»: sheet on the phone, window on the computer. Creates
 * the adult and the invitation once (a second tap reuses them), then on the
 * phone opens «Manda l'invito a <nome>». `onFinish` runs once the flow has
 * left, with the id of the person created (if any) so the page can read again.
 */
export function InviteFlow({
  taken,
  desktop,
  onFinish,
}: {
  taken: ReadonlyArray<TakenColor>;
  desktop: boolean;
  onFinish: (memberId: string | null) => void;
}) {
  const base = useId();
  const formId = `${base}-form`;
  const nameId = `${base}-nome`;
  const colorHelpId = `${base}-colore-aiuto`;
  const colorErrorId = `${base}-colore-errore`;
  const colorRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const created = useRef<Invitation | null>(null);
  const createdId = useRef<string | null>(null);
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [color, setColor] = useState<ChoosableColor | null>(() =>
    firstFreeColor(taken),
  );
  const [justTaken, setJustTaken] = useState<ChoosableColor[]>([]);
  const [nameError, setNameError] = useState<string | undefined>();
  const [colorError, setColorError] = useState<string | undefined>();
  const [colorFocusTick, setColorFocusTick] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [send, setSend] = useState<Invitation | null>(null);

  const allTaken: TakenColor[] = [
    ...taken,
    ...justTaken
      .filter((c) => !taken.some((other) => other.color === c))
      .map((c) => ({ color: c })),
  ];

  function focusColor() {
    colorRef.current
      ?.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')
      ?.focus();
  }

  // After «colour taken in the meantime» the radios have just re-rendered.
  useEffect(() => {
    if (colorFocusTick > 0) focusColor();
  }, [colorFocusTick]);

  /** Checks the fields, creates the invitation once and returns it. */
  async function ensure(): Promise<Invitation | null> {
    const clean = name.trim().replace(/\s+/g, " ");
    setFailure(null);
    if (!clean) {
      setNameError(MEMBER_NAME_ERROR);
      document.getElementById(nameId)?.focus();
      return null;
    }
    setNameError(undefined);
    if (!color) {
      // «Full» only when no colour is left; otherwise the colour error stays
      // and the focus goes back to the grid (CA-19).
      if (!firstFreeColor(allTaken)) setFailure("full");
      focusColor();
      return null;
    }
    if (created.current) return created.current;

    let memberId = createdId.current;
    if (!memberId) {
      let result: Awaited<ReturnType<typeof inviteAdult>>;
      try {
        result = await inviteAdult(clean, color);
      } catch {
        result = { ok: false, reason: "network" };
      }
      if (!result.ok) {
        if (result.reason === "color-taken") {
          setJustTaken((list) => [...list, color]);
          setColor(null);
          setColorError(MEMBER_COLOR_TAKEN_ERROR);
          setColorFocusTick((n) => n + 1);
        } else {
          setFailure(result.reason);
        }
        return null;
      }
      memberId = result.memberId;
      createdId.current = memberId;
    }

    // The token is read apart, with a second call: it never comes with the page.
    let prepared: Awaited<ReturnType<typeof prepareInvitation>>;
    try {
      prepared = await prepareInvitation(memberId);
    } catch {
      prepared = { ok: false, reason: "network" };
    }
    if (!prepared.ok) {
      setFailure(prepared.reason);
      return null;
    }
    created.current = { memberId, name: clean, token: prepared.token };
    return created.current;
  }

  async function run(how: "send" | "copy" | "finish") {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    const invitation = await ensure();
    busy.current = false;
    setSaving(false);
    if (!invitation) return;
    if (how === "send") {
      setSend(invitation);
      return;
    }
    await copyInviteLink(invitation.token, invitation.name, showToast);
    if (how === "finish") setLeaving(true);
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(desktop ? "finish" : "send");
  };

  const colorDescribedBy = [colorHelpId, colorError ? colorErrorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <Sheet
        open
        tall={!desktop}
        layout="finestra"
        title={desktop ? it.inviteHeading : it.inviteSheetTitle}
        onClose={() => onFinish(createdId.current)}
        closeRequested={leaving}
        locked={saving}
        footer={
          desktop ? (
            <SheetFooterGroups
              start={
                <Button variant="link" onClick={() => void run("copy")}>
                  {it.copyLink}
                </Button>
              }
            >
              <Button variant="secondary" onClick={() => setLeaving(true)}>
                {it.cancel}
              </Button>
              <Button type="submit" form={formId} loading={saving}>
                {it.send}
              </Button>
            </SheetFooterGroups>
          ) : (
            <div className="invito-foglio__piede">
              <Button type="submit" form={formId} full loading={saving}>
                {it.send}
              </Button>
              <p className="invito-foglio__nota">{it.linkValid}</p>
            </div>
          )
        }
        data-testid="invita-foglio"
      >
        <form
          id={formId}
          className="modulo-foglio"
          method="post"
          noValidate
          onSubmit={onSubmit}
        >
          {desktop ? null : (
            <p className="invito-foglio__titolo">{it.inviteHeading}</p>
          )}
          <p className="invito-foglio__frase">{it.inviteLead}</p>
          <TextField
            id={nameId}
            label={it.nameLabel}
            maxLength={MEMBER_NAME_MAX_LENGTH}
            autoComplete="off"
            value={name}
            error={nameError}
            onChange={(event) => setName(event.target.value)}
          />
          <div
            ref={colorRef}
            className={
              colorError
                ? "campo campo--colori-nomi campo--errore"
                : "campo campo--colori-nomi"
            }
          >
            <span className="campo__etichetta">{it.colorLabel}</span>
            <ColorChoice
              aria-label={it.colorLabel}
              named
              takenName="comma"
              value={color}
              onChange={(next) => {
                setColor(next);
                setColorError(undefined);
              }}
              taken={allTaken}
              invalid={colorError ? true : undefined}
              describedBy={colorDescribedBy}
              idPrefix={`${base}-colore`}
            />
            <p className="campo__aiuto" id={colorHelpId}>
              {it.colorHelp}
              {desktop ? ` ${it.linkValid}` : ""}
            </p>
            {colorError ? (
              <p className="campo__errore" id={colorErrorId} role="alert">
                <Icon name="triangle-alert" size="s" />
                {colorError}
              </p>
            ) : null}
          </div>
          {failure ? (
            <Alert
              variant="errore"
              icon={failure === "network" ? "wifi-off" : "circle-alert"}
            >
              {failure === "full"
                ? HOUSEHOLD_FULL_MESSAGE
                : failure === "network"
                  ? it.prepareFailedNetwork
                  : it.prepareFailedServer}
            </Alert>
          ) : null}
        </form>
      </Sheet>
      {send ? (
        <SendSheet
          invitation={send}
          onClose={() => {
            setSend(null);
            setLeaving(true);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * «Manda l'invito a <nome>» (phone): the message, editable and never saved,
 * and the ways to send it. The link is added after the message.
 */
export function SendSheet({
  invitation,
  onClose,
}: {
  invitation: Invitation;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [message, setMessage] = useState(() => defaultMessage(invitation.name));
  const [closing, setClosing] = useState(false);

  const link = () => buildInviteLink(window.location.origin, invitation.token);
  const text = () => `${message.trim()} ${link()}`.trim();

  return (
    <Sheet
      open
      tall
      title={t(it.sendTitle, { name: invitation.name })}
      onClose={onClose}
      closeRequested={closing}
      data-testid="manda-invito-foglio"
    >
      <div className="modulo-foglio">
        <div className="invito-messaggio">
          <TextField
            multiline
            className="campo--alto"
            label={it.messageLabel}
            maxLength={MESSAGE_MAX_LENGTH}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <Tag small className="invito-messaggio__segno">
            <span aria-hidden="true">{it.messageLinkTag}</span>
          </Tag>
          <VisuallyHidden>{it.messageHelp}</VisuallyHidden>
        </div>
        <List flush>
          <ListRow
            icon="message-circle"
            title={it.whatsapp}
            arrow
            onClick={() => {
              window.open(
                `https://wa.me/?text=${encodeURIComponent(text())}`,
                "_blank",
                "noopener,noreferrer",
              );
              setClosing(true);
            }}
          />
          <ListRow
            icon="message-square"
            title={it.messages}
            arrow
            onClick={() => {
              setClosing(true);
              window.location.href = `sms:?&body=${encodeURIComponent(text())}`;
            }}
          />
          <ListRow
            icon="copy"
            title={it.copyLink}
            arrow
            onClick={() => {
              void copyInviteLink(invitation.token, invitation.name, showToast);
              setClosing(true);
            }}
          />
        </List>
      </div>
    </Sheet>
  );
}

/**
 * «Manda di nuovo» on the computer: the window with the link of the person.
 * Same token and expiry as before for a valid invitation.
 */
export function ResendWindow({
  invitation,
  onClose,
}: {
  invitation: Invitation;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [closing, setClosing] = useState(false);
  return (
    <Sheet
      open
      layout="finestra"
      title={t(it.sendTitle, { name: invitation.name })}
      onClose={onClose}
      closeRequested={closing}
      footer={
        <SheetFooterGroups
          start={
            <Button
              variant="link"
              onClick={() =>
                void copyInviteLink(
                  invitation.token,
                  invitation.name,
                  showToast,
                )
              }
            >
              {it.copyLink}
            </Button>
          }
        >
          <Button variant="secondary" onClick={() => setClosing(true)}>
            {it.cancel}
          </Button>
        </SheetFooterGroups>
      }
      data-testid="manda-invito-finestra"
    >
      <p className="invito-foglio__frase">{it.linkValid}</p>
    </Sheet>
  );
}
