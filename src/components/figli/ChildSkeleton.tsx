"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon/Icon";
import { useIsDesktop } from "@/components/ui/overlay";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { brandText } from "@/lib/brand";
import { it } from "./messages/it";

/** A row of data: a bar at 20% above and one at 60% below. */
function RowSkeleton() {
  return (
    <div className="scheletro-dato">
      <Skeleton shape="testo" className="figlio-scheletro-20" />
      <Skeleton shape="testo" className="figlio-scheletro-60" />
    </div>
  );
}

/** A section: a title bar at 30% and three rows. */
function SectionSkeleton() {
  return (
    <div className="figlio-sezione">
      <Skeleton shape="titolo" className="scheletro-barra--30" />
      <div className="righe-scheletro">
        {Array.from({ length: 3 }, (_, index) => (
          <RowSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}

/**
 * The shape of the profile while it loads: head, two buttons and two blocks
 * of rows. Same in the server `loading.tsx` and while the browser reads the
 * data. On a computer «← Il tuo Nest» is real and the blocks sit in two
 * columns.
 */
export function ChildSkeleton() {
  const desktop = useIsDesktop();
  return (
    <div className="colonne-profilo figlio-colonne">
      <div className="colonne-profilo__colonna">
        {desktop ? (
          <Link href="/nest" className="figlio-indietro">
            <Icon name="arrow-left" />
            {brandText(it.backToNest)}
          </Link>
        ) : null}
        <SkeletonGroup aria-live="polite" label={it.loading}>
          <div className="testa-persona">
            <Skeleton shape="cerchio" />
            <div className="testa-persona__testi">
              <Skeleton shape="testo" className="figlio-scheletro-40" />
              <Skeleton shape="testo" className="figlio-scheletro-70" />
            </div>
          </div>
          <div className="figlio-pulsanti">
            <Skeleton shape="bottone" className="figlio-scheletro-pulsante" />
            <Skeleton shape="bottone" className="figlio-scheletro-pulsante" />
          </div>
          <SectionSkeleton />
          {desktop ? null : <SectionSkeleton />}
        </SkeletonGroup>
      </div>
      {desktop ? (
        <div className="colonne-profilo__colonna" aria-hidden="true">
          <SectionSkeleton />
        </div>
      ) : null}
    </div>
  );
}
