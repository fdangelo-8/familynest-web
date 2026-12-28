"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { changeAnswer, createNest } from "@/app/onboarding/actions";
import { Alert } from "@/components/ui/Alert/Alert";
import { Button } from "@/components/ui/Button/Button";
import { ChoiceGroup } from "@/components/ui/ChoiceGroup/ChoiceGroup";
import { Icon } from "@/components/ui/Icon/Icon";
import { brandText, messages } from "@/lib/brand";
import { clearDeviceData } from "@/lib/device-data";
import { haptic } from "@/lib/haptic";
import { it } from "@/lib/i18n/messages/it";
import { CHOICES, isLiving, type Living } from "./choices";
import { StepFooter, StepFrame, StepHeading } from "./StepFrame";

type Failure = "network" | "server";

const text = it.onboarding;

const FAILURE_TEXT: Record<Failure, string> = {
  network: brandText(messages.onboarding.createFailedNetwork),
  server: brandText(messages.onboarding.createFailedServer),
};

const SIGN_OUT_FORM = "onboarding-signout";
const NOTE_ID = "onboarding-nota";

/**
 * Step 1 of the first start (A21 #554 §3): who lives with the person.
 * «Continua» creates the Nest on the server, or, with `saved`, only updates the
 * answer of the existing Nest.
 */
export function OnboardingStep({
  greeting,
  saved = null,
}: {
  greeting: string;
  /** Answer already saved: set when the administrator comes back from step 2 */
  saved?: Living | null;
}) {
  const [value, setValue] = useState<Living | null>(saved);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const busy = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  // Whoever lives alone skips the invitation: 3 steps instead of 4.
  const total = value === "solo" ? 3 : 4;

  useEffect(() => {
    if (failure) alertRef.current?.focus();
  }, [failure]);

  async function submit() {
    if (!value || busy.current) return;
    busy.current = true;
    setSending(true);
    setFailure(null);
    let result: Awaited<ReturnType<typeof createNest>> | null = null;
    try {
      result = saved ? await changeAnswer(value) : await createNest(value);
    } catch {
      result = null;
    }
    if (result?.status === "ok") {
      // Stays in loading until the page changes.
      router.replace(result.destination);
      return;
    }
    busy.current = false;
    setSending(false);
    setFailure(result ? "server" : "network");
  }

  function choose(next: string) {
    if (sending || !isLiving(next) || next === value) return;
    setValue(next);
    haptic("leggera");
  }

  const signOut = (
    // «Indietro» signs out of this device (POST), then goes to /accesso.
    <form
      id={SIGN_OUT_FORM}
      method="post"
      action="/auth/signout"
      onSubmit={() => {
        clearDeviceData();
      }}
    />
  );

  return (
    <StepFrame
      phrase={{ title: text.scene.livingTitle, lead: text.scene.livingText }}
      current={1}
      total={total}
      back={
        <button
          type="submit"
          form={SIGN_OUT_FORM}
          className="btn-icona btn-icona--nudo"
          aria-label={text.back}
          disabled={sending}
        >
          <Icon name="arrow-left" />
        </button>
      }
    >
      {signOut}
      <StepHeading above={greeting} title={text.living.title} />
      <div className="passo-avvio__contenuto">
        <ChoiceGroup
          label={text.living.title}
          options={CHOICES.map((choice) => ({
            value: choice.value,
            title: choice.title,
            line: choice.line,
            figure: choice.figure,
          }))}
          value={value}
          onChange={choose}
          busy={sending}
          aria-describedby={value ? undefined : NOTE_ID}
        />
        {value ? null : (
          <p className="campo__aiuto passo-avvio__nota" id={NOTE_ID}>
            {text.living.note}
          </p>
        )}
        {failure ? (
          <Alert
            variant="errore"
            icon={failure === "network" ? "wifi-off" : "circle-alert"}
            alertRef={alertRef}
            tabIndex={-1}
            action={
              <Button variant="link" onClick={() => void submit()}>
                {text.retry}
              </Button>
            }
          >
            {FAILURE_TEXT[failure]}
          </Alert>
        ) : null}
      </div>
      <StepFooter>
        <Button
          variant="secondary"
          type="submit"
          form={SIGN_OUT_FORM}
          small
          disabled={sending}
          className="passo-avvio__solo-computer"
        >
          {text.back}
        </Button>
        <Button
          small
          inactive={!value}
          loading={sending}
          aria-describedby={value ? undefined : NOTE_ID}
          onClick={() => void submit()}
          className="passo-avvio__principale"
        >
          {text.next}
        </Button>
      </StepFooter>
    </StepFrame>
  );
}
