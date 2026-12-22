import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "./messages/it";

/**
 * The shape of the list of the wish lists while it opens: the title, the
 * sentence and the title of the occasions are real; two rows with a circle and
 * three with the date come as skeleton (spec §5). Used by `loading.tsx` and by
 * the page while it reads.
 */
export function WishlistsLoading({ computer = false }: { computer?: boolean }) {
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--liste-desideri"
    >
      <div className="liste-desideri">
        <h1
          className={
            computer
              ? "t-titolo-pagina liste-desideri__titolo visivamente-nascosto"
              : "t-titolo-pagina liste-desideri__titolo"
          }
        >
          {it.title}
        </h1>
        <p className="liste-desideri__frase">{it.intro}</p>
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
          <SkeletonGroup
            label={it.loading}
            className="liste-desideri__scheletro"
          >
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
      </div>
    </main>
  );
}
