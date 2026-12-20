import { LeaveWaiting } from "@/components/profilo/LeaveWaiting";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";

/** A row of data: a bar at 25% above and one at 55% below. */
function DataRowSkeleton() {
  return (
    <div className="scheletro-dato">
      <Skeleton shape="testo" className="scheletro-barra--25" />
      <Skeleton shape="testo" className="scheletro-barra--55" />
    </div>
  );
}

/** A row of settings: a circle of 24 and two bars, at 40% and 30%. */
function SettingRowSkeleton() {
  return (
    <div className="scheletro-voce">
      <Skeleton shape="cerchio" />
      <div className="scheletro-voce__testi">
        <Skeleton shape="testo" className="scheletro-barra--40" />
        <Skeleton shape="testo" className="scheletro-barra--30" />
      </div>
    </div>
  );
}

/**
 * Shown inside the frame while «Il tuo profilo» loads, with the shape of the
 * page: the head, four rows of data and three rows of settings. The two ways
 * out are already there but still (they work when the page arrives).
 */
export default function Loading() {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina-desktop">
      <SkeletonGroup className="colonne-profilo">
        <div className="colonne-profilo__colonna">
          <div className="testa-persona">
            <Skeleton shape="cerchio" />
            <div className="testa-persona__testi">
              <Skeleton shape="testo" />
              <Skeleton shape="testo-corto" />
            </div>
          </div>
          <div className="righe-scheletro">
            {Array.from({ length: 4 }, (_, index) => (
              <DataRowSkeleton key={index} />
            ))}
          </div>
        </div>
        <div className="colonne-profilo__colonna">
          <div className="righe-scheletro colonne-profilo__blocco--filo">
            {Array.from({ length: 3 }, (_, index) => (
              <SettingRowSkeleton key={index} />
            ))}
          </div>
          <div className="colonne-profilo__blocco--filo">
            <LeaveWaiting />
          </div>
        </div>
      </SkeletonGroup>
    </main>
  );
}
