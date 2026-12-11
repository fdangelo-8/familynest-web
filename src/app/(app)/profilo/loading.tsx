import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";

/**
 * Shown inside the frame while «Il tuo profilo» loads, with the shape of the
 * page: the head, four rows of data and three rows of settings. The two ways
 * out wait for the page.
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
              <Skeleton key={index} shape="riga" />
            ))}
          </div>
        </div>
        <div className="colonne-profilo__colonna">
          <div className="righe-scheletro colonne-profilo__blocco--filo">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} shape="riga" />
            ))}
          </div>
        </div>
      </SkeletonGroup>
    </main>
  );
}
