import { AccessScene } from "@/components/ui/AccessFrame/AccessFrame";
import { HouseArch } from "@/components/ui/HouseArch/HouseArch";
import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { it } from "@/lib/i18n/messages/it";

/**
 * Shown while `/invito` reads the invitation. It says nothing of the Nest and
 * does not hint at which state is coming: no heading, no name, no spinner.
 */
export function InviteSkeleton() {
  return (
    <div className="accesso-cornice">
      <AccessScene phrase={{ title: [] }} time="giorno" />
      <main className="invito-ricevuto tema-notte" aria-busy="true">
        <VisuallyHidden>{it.loading}</VisuallyHidden>
        <div className="invito-ricevuto__gruppo" aria-hidden="true">
          <HouseArch className="invito-ricevuto__tetto" breathing={false} />
          <div className="invito-ricevuto__sk-titolo">
            <Skeleton shape="titolo" night />
            <Skeleton shape="titolo" night />
          </div>
          <Skeleton shape="scheda" night className="invito-ricevuto__sk-nota" />
          <div className="invito-ricevuto__azioni">
            <Skeleton shape="bottone" night />
            <Skeleton shape="bottone" night />
            <Skeleton shape="bottone" night />
          </div>
        </div>
      </main>
    </div>
  );
}
