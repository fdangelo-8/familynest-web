"use client";

import {
  BackArrow,
  StepFooter,
  StepFrame,
} from "@/components/onboarding/StepFrame";
import { Button } from "@/components/ui/Button/Button";
import { CHOOSABLE_COLORS } from "@/components/ui/ColorChoice/ColorChoice";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { it } from "@/lib/i18n/messages/it";

/**
 * Shown while the colour page reads the invitation: the bar (arrow and steps)
 * is real, the rest waits, with the shape of what is coming.
 */
export function InviteColorSkeleton() {
  return (
    <StepFrame
      phrase={{ title: [] }}
      sceneTime="giorno"
      current={1}
      total={2}
      back={<BackArrow href="/invito?da=colore" />}
      busy
    >
      <VisuallyHidden>{it.loading}</VisuallyHidden>
      <div className="invito-colore__scheletro" aria-hidden="true">
        <Skeleton shape="cerchio" className="invito-colore__sk-avatar" />
        <Skeleton shape="titolo" className="invito-colore__sk-titolo" />
        <Skeleton shape="testo" className="invito-colore__sk-riga" />
        <Skeleton shape="testo-corto" />
        <div className="invito-colore__sk-colori">
          {CHOOSABLE_COLORS.map((color) => (
            <div key={color}>
              <Skeleton shape="cerchio" />
              <Skeleton shape="testo-corto" />
            </div>
          ))}
        </div>
      </div>
      <div className="invito-colore__fondo">
        <StepFooter>
          {/* On a computer the arrow is hidden: «Indietro» is here (#143). */}
          <Button
            variant="secondary"
            href="/invito?da=colore"
            className="passo-avvio__solo-computer"
          >
            {it.back}
          </Button>
          <Skeleton shape="bottone" />
        </StepFooter>
      </div>
    </StepFrame>
  );
}
