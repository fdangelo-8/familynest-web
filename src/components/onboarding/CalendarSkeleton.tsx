"use client";

import { Button } from "@/components/ui/Button/Button";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "@/lib/i18n/messages/it";
import { calendarPhrase } from "./CalendarParts";
import { StepFooter, StepFrame } from "./StepFrame";

const text = it.onboarding;

/**
 * Shown while the page reads the linked accounts (A21 #554 §5.2): the bar is
 * real, heading, rows and promises are bars and the button waits. The arrow
 * depends on who is here, which only the server knows.
 */
export function CalendarSkeleton() {
  return (
    <StepFrame phrase={calendarPhrase()} current={3} total={4} busy>
      <SkeletonGroup className="passo-avvio__scheletro">
        <Skeleton className="passo-avvio__sk-sopra" />
        <Skeleton shape="titolo" className="passo-avvio__sk-titolo" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="passo-avvio__sk-collega">
            <Skeleton shape="cerchio" />
            <div>
              <Skeleton />
              <Skeleton shape="testo-corto" />
            </div>
            <Skeleton shape="bottone" />
          </div>
        ))}
        {[0, 1].map((i) => (
          <div key={i} className="passo-avvio__sk-collega">
            <Skeleton shape="cerchio" />
            <div>
              <Skeleton />
              <Skeleton shape="testo-corto" />
            </div>
          </div>
        ))}
      </SkeletonGroup>
      <StepFooter>
        <Button small disabled className="passo-avvio__principale">
          {text.calendar.without}
        </Button>
      </StepFooter>
    </StepFrame>
  );
}
