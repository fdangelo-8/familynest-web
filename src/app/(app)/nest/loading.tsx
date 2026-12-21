import { BarSubtitle } from "@/components/ui/AppFrame/BarAction";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { BarSubtitle } from "@/components/ui/AppFrame/BarAction";
import { yourNest } from "@/lib/brand";
import { it } from "@/components/nest/messages/it";

/**
 * Shown inside the frame while «Il tuo Nest» loads: the title and the title of
 * the first group are fixed texts; four rows with a circle where the people
 * come. Nothing else: the rest depends on the state of the Nest. The group sits
 * in the same `section` as on the loaded page, so nothing jumps when it ends.
 */
export default function Loading() {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--nest">
      <BarSubtitle loading />
      <div className="nest">
        <h1 className="t-titolo-pagina nest__titolo">{yourNest()}</h1>
        <section className="nest__gruppo">
          <div className="titolo-gruppo">
            <h2 className="titolo-gruppo__titolo">{it.people}</h2>
          </div>
          <SkeletonGroup label={it.loading} className="nest__scheletro">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="nest__scheletro-riga" key={index}>
                <Skeleton shape="cerchio" />
                <div className="nest__scheletro-testi">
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
