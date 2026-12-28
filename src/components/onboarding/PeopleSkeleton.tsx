"use client";

import { Button } from "@/components/ui/Button/Button";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "@/lib/i18n/messages/it";
import { peoplePhrase } from "./people-texts";
import { BackArrow, StepFooter, StepFrame } from "./StepFrame";

const text = it.onboarding;

/**
 * Shown while the page reads the Nest (A21 #554 §4.2): the bar is real, the
 * heading and six faces are bars, «Continua» waits. The step count is the
 * default (4): the real one arrives with the list.
 */
export function PeopleSkeleton() {
  return (
    <StepFrame
      phrase={peoplePhrase(null)}
      current={2}
      total={4}
      busy
      back={<BackArrow href="/onboarding?cambia=1" />}
    >
      <SkeletonGroup className="passo-avvio__scheletro">
        <Skeleton className="passo-avvio__sk-sopra" />
        <Skeleton shape="titolo" className="passo-avvio__sk-titolo" />
        <Skeleton className="passo-avvio__sk-riga" />
        <Skeleton className="passo-avvio__sk-riga passo-avvio__sk-corta" />
        <div className="passo-avvio__sk-volti">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i}>
              <Skeleton shape="cerchio" />
              <Skeleton />
              <Skeleton shape="testo-corto" />
            </div>
          ))}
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
