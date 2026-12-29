"use client";

import { useEffect, useRef, useState } from "react";
import { acceptInvitation } from "@/app/(pubblico)/invito/actions";
import {
  BackArrow,
  StepFooter,
  StepFrame,
} from "@/components/onboarding/StepFrame";
import { Alert } from "@/components/ui/Alert/Alert";
import { Avatar } from "@/components/ui/Avatar/Avatar";
import { Button } from "@/components/ui/Button/Button";
import {
  ColorChoice,
  firstFreeColor,
  type ChoosableColor,
  type TakenColor,
} from "@/components/ui/ColorChoice/ColorChoice";
import { Icon } from "@/components/ui/Icon/Icon";
import { HOUSEHOLD_FULL_MESSAGE } from "@/lib/household-limits";
import { t } from "@/lib/i18n";
import { it } from "@/lib/i18n/messages/it";
import { colorWithArticle } from "@/lib/member-colors";
import { clearDeviceData } from "@/lib/device-data";
import { invitePhrase } from "./invite-scene";
import { colorAlreadyTaken, colorPicked } from "./invite-text";

export type InviteColorProps = {
  nestName: string;
  inviteeName: string;
  /** Colour the inviter gave: chosen at the start */
  inviteeColor: ChoosableColor;
  /** `null` when whoever invited has left the Nest */
  inviterName: string | null;
  /** Colours of the other members, with their names (only after signing in) */
  taken: TakenColor[];
};

type Notice =
  | { kind: "taken"; text: string }
  | { kind: "failure"; failure: "network" | "server" }
  | { kind: "full" };

/** The arrow of the colour page: the welcome page, without going back here. */
export const INVITE_BACK_PATH = "/invito?da=colore";

const texts = it.invito.color;
const PREFIX = "colore";
const HINT_ID = "colore-aiuto";
const ERROR_ID = "colore-errore";

/**
 * «Scegli il tuo colore» of an invitation (A22 #555), in the frame of the
 * first start. Choosing a colour writes nothing: only «Continua» joins the
 * Nest, in one server action.
 */
export function InviteColor({
  nestName,
  inviteeName,
  inviteeColor,
  inviterName,
  taken: initialTaken,
}: InviteColorProps) {
  const [taken, setTaken] = useState<TakenColor[]>(initialTaken);
  const [givenAway] = useState(() =>
    initialTaken.some((entry) => entry.color === inviteeColor),
  );
  const [value, setValue] = useState<ChoosableColor | null>(
    givenAway ? null : inviteeColor,
  );
  const [groupError, setGroupError] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sending, setSending] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{
    id: string;
    n: number;
  } | null>(null);
  const busy = useRef(false);
  const fullRef = useRef<HTMLDivElement>(null);
  // The line names the colour the inviter gave: it does not change.
  const [line] = useState(() =>
    givenAway
      ? colorAlreadyTaken(inviteeColor)
      : colorPicked(inviterName, inviteeColor),
  );

  useEffect(() => {
    if (focusTarget) document.getElementById(focusTarget.id)?.focus();
  }, [focusTarget]);

  const full = notice?.kind === "full";

  useEffect(() => {
    if (full) fullRef.current?.focus();
  }, [full]);

  function focusColor(color: ChoosableColor | null) {
    if (color) setFocusTarget({ id: `${PREFIX}-${color}`, n: Date.now() });
  }

  function choose(color: ChoosableColor) {
    setValue(color);
    setGroupError(false);
    // The warning about the colour taken goes away with the next choice.
    setNotice((current) => (current?.kind === "taken" ? null : current));
  }

  async function submit() {
    if (busy.current) return;
    if (!value) {
      setGroupError(true);
      focusColor(firstFreeColor(taken));
      return;
    }
    // A failure notice stays while «Riprova» works, so its button keeps focus.
    setNotice((current) => (current?.kind === "failure" ? current : null));
    if (!navigator.onLine) {
      setNotice({ kind: "failure", failure: "network" });
      return;
    }
    busy.current = true;
    setSending(true);
    let result: Awaited<ReturnType<typeof acceptInvitation>> | null = null;
    try {
      result = await acceptInvitation(value);
    } catch {
      result = null;
    }
    if (result?.status === "go") {
      // Another Nest: nothing kept before stays on this device (#691).
      await clearDeviceData();
      // Stays in loading until the page changes. A full load: the destination
      // can be a route handler that deletes the invitation cookie.
      window.location.replace(result.destination);
      return;
    }
    busy.current = false;
    setSending(false);
    if (!result) {
      setNotice({ kind: "failure", failure: "network" });
    } else if (result.status === "error") {
      setNotice({ kind: "failure", failure: result.kind });
    } else if (result.status === "full") {
      setNotice({ kind: "full" });
    } else if (result.status === "taken") {
      const by = result.taken.find((entry) => entry.color === value)?.by;
      setTaken(result.taken);
      setNotice({
        kind: "taken",
        text: by
          ? t(texts.justTaken, { name: by, color: colorWithArticle(value) })
          : texts.justTakenUnknown,
      });
      // Back to the colour the inviter gave if it is free, otherwise none.
      setValue(
        result.taken.some((entry) => entry.color === inviteeColor)
          ? null
          : inviteeColor,
      );
    }
  }

  const alert = !notice ? null : notice.kind === "failure" ? (
    <Alert
      variant="errore"
      icon={notice.failure === "network" ? "wifi-off" : "circle-alert"}
      action={
        <Button variant="link" onClick={() => void submit()}>
          {it.retry}
        </Button>
      }
    >
      {texts[notice.failure]}
    </Alert>
  ) : notice.kind === "full" ? (
    <Alert variant="errore" alertRef={fullRef} tabIndex={-1}>
      {HOUSEHOLD_FULL_MESSAGE}
    </Alert>
  ) : (
    <Alert variant="errore">{notice.text}</Alert>
  );

  return (
    <StepFrame
      phrase={invitePhrase(inviterName, nestName)}
      sceneTime="giorno"
      current={1}
      total={2}
      back={<BackArrow href={INVITE_BACK_PATH} disabled={sending} />}
    >
      <Avatar
        name={inviteeName}
        color={value ?? "neutro"}
        nameShown
        className="invito-colore__avatar"
      />
      <h1 className="passo-avvio__titolo invito-colore__titolo">
        {texts.title}
      </h1>
      <p className="passo-avvio__testo">{line}</p>
      <div className="invito-colore__colori">
        <ColorChoice
          size="grande"
          aria-label={texts.group}
          value={value}
          onChange={choose}
          taken={taken}
          disabled={full}
          busy={sending}
          invalid={groupError}
          describedBy={groupError ? ERROR_ID : HINT_ID}
          idPrefix={PREFIX}
        />
      </div>
      {groupError ? (
        <p className="campo__errore invito-colore__aiuto" id={ERROR_ID}>
          <Icon name="circle-alert" size="s" />
          {texts.required}
        </p>
      ) : (
        <p className="campo__aiuto invito-colore__aiuto" id={HINT_ID}>
          {texts.hint}
        </p>
      )}
      <div className="invito-colore__fondo">
        {alert}
        <StepFooter>
          <Button
            variant="secondary"
            href={INVITE_BACK_PATH}
            disabled={sending}
            className="passo-avvio__solo-computer"
          >
            {it.back}
          </Button>
          <Button
            className="passo-avvio__principale"
            disabled={full}
            loading={sending}
            onClick={() => void submit()}
          >
            {texts.next}
          </Button>
        </StepFooter>
      </div>
    </StepFrame>
  );
}
