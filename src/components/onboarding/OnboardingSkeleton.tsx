"use client";

import { Button } from "@/components/ui/Button/Button";
import { Icon } from "@/components/ui/Icon/Icon";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "@/lib/i18n/messages/it";
import { StepFooter, StepFrame } from "./StepFrame";

const text = it.onboarding;

/**
 * Step 1 while the page reads the person (A21 #554 §3.2): the bar is real, the
 * heading and the four cards are bars, «Continua» waits.
 */
export function OnboardingSkeleton() {
  return (
    <StepFrame
      phrase={{ title: text.scene.livingTitle, lead: text.scene.livingText }}
      current={1}
      total={4}
      busy
      back={
        <button
          type="button"
          className="btn-icona btn-icona--nudo"
          aria-label={text.back}
          disabled
        >
          <Icon name="arrow-left" />
        </button>
      }
    >
      <SkeletonGroup className="passo-avvio__scheletro">
        <Skeleton className="passo-avvio__sk-sopra" />
        <Skeleton shape="titolo" className="passo-avvio__sk-titolo" />
        <div className="passo-avvio__sk-schede">
          <Skeleton shape="scheda" className="passo-avvio__sk-scheda" />
          <Skeleton shape="scheda" className="passo-avvio__sk-scheda" />
          <Skeleton shape="scheda" className="passo-avvio__sk-scheda-alta" />
          <Skeleton shape="scheda" className="passo-avvio__sk-scheda" />
        </div>
      </SkeletonGroup>
      <StepFooter>
        <Button small disabled className="passo-avvio__principale">
          {text.next}
        </Button>
      </StepFooter>
    </StepFrame>
  );
}
