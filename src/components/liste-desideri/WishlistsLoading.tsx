import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { WishlistSkeleton } from "@/components/lista-desideri/WishlistSkeleton";
import { it } from "./messages/it";

/** The rows of the children and of the occasions as skeleton (spec §5). */
export function ChildrenSkeleton() {
  return (
    <>
      <SkeletonGroup label={it.loading} className="liste-desideri__scheletro">
        {Array.from({ length: 2 }, (_, index) => (
          <div className="liste-desideri__scheletro-riga" key={index}>
            <Skeleton shape="cerchio" />
            <div className="liste-desideri__scheletro-testi">
              <Skeleton shape="testo-corto" />
              <Skeleton shape="testo" />
            </div>
          </div>
        ))}
      </SkeletonGroup>
      <section className="liste-desideri__gruppo">
        <h2 className="liste-desideri__sezione">{it.occasions}</h2>
        <SkeletonGroup label={it.loading} className="liste-desideri__scheletro">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              className="liste-desideri__scheletro-riga liste-desideri__scheletro-riga--data"
              key={index}
            >
              <div className="liste-desideri__scheletro-data">
                <Skeleton shape="testo-corto" />
                <Skeleton shape="scheda" />
              </div>
              <div className="liste-desideri__scheletro-testi">
                <Skeleton shape="testo-corto" />
                <Skeleton shape="testo" />
              </div>
            </div>
          ))}
        </SkeletonGroup>
      </section>
    </>
  );
}

/**
 * The shape of the list of the wish lists while the page opens: the title, the
 * sentence and the title of the occasions are real; two rows with a circle and
 * three with the date come as skeleton (spec §5). On a computer the page is
 * two columns: the children on the left, the list on the right (table 09).
 * Used by `loading.tsx` and by the page while it reads.
 */
export function WishlistsLoading({ computer = false }: { computer?: boolean }) {
  if (computer) {
    return (
      <main
        id="contenuto"
        tabIndex={-1}
        className="pagina pagina--liste-desideri"
      >
        <h1 className="visivamente-nascosto">{it.title}</h1>
        <div className="colonne-desideri">
          <div className="colonne-desideri__sinistra">
            <ChildrenSkeleton />
          </div>
          <div className="colonne-desideri__destra lista-desideri">
            <WishlistSkeleton computer />
          </div>
        </div>
      </main>
    );
  }
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      <div className="liste-desideri">
        <h1 className="t-titolo-pagina liste-desideri__titolo">{it.title}</h1>
        <p className="liste-desideri__frase">{it.intro}</p>
        <ChildrenSkeleton />
      </div>
    </main>
  );
}
