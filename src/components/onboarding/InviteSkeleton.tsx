"use client";

import { Button } from "@/components/ui/Button/Button";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "@/lib/i18n/messages/it";
import { CALENDAR_PATH } from "./invite-routes";
import { invitePhrase } from "./invite-texts";
import { BackArrow, StepFooter, StepFrame } from "./StepFrame";

const text = it.onboarding;

/**
 * Shown while the page reads the adult (A21 #554 §6.3): the bar is real, the
 * heading and the lines are bars and the button waits. No invitation is
 * created here.
 */
export function InviteSkeleton() {
  return (
    <StepFrame
      phrase={invitePhrase()}
      current={4}
      total={4}
      busy
      back={<BackArrow href={CALENDAR_PATH} />}
    >
      <SkeletonGroup className="passo-avvio__scheletro">
        <Skeleton className="passo-avvio__sk-sopra" />
        <Skeleton shape="titolo" className="passo-avvio__sk-titolo" />
        <Skeleton className="passo-avvio__sk-riga" />
        <Skeleton className="passo-avvio__sk-riga" />
        <Skeleton className="passo-avvio__sk-riga passo-avvio__sk-corta" />
      </SkeletonGroup>
      <StepFooter>
        <Button small disabled className="passo-avvio__principale">
          {text.invite.sendShort}
        </Button>
        <Skeleton className="passo-avvio__sk-uscita" />
      </StepFooter>
    </StepFrame>
  );
}
