import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { messages } from "@/lib/brand";

const texts = messages.calendariCollegati;

/** The fixed texts show at once; where the data come, shapes of the same size. */
export default function Loading() {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--collegati">
      <div className="collegati">
        <h1 className="collegati__titolo collegati__titolo--barra">
          {texts.title}
        </h1>
        <p className="collegati__frase">{texts.icloud.intro}</p>
        <SkeletonGroup className="collegati__gruppo collegati__scheletro">
          <Skeleton className="scheletro-barra--40" />
          {[0, 1].map((row) => (
            <div className="scheletro-voce" key={row}>
              <Skeleton shape="cerchio" />
              <div className="scheletro-voce__testi">
                <Skeleton className="scheletro-barra--55" />
                <Skeleton shape="testo" />
              </div>
            </div>
          ))}
          <Skeleton className="scheletro-barra--55" />
          {[0, 1].map((row) => (
            <div className="scheletro-voce" key={row}>
              <Skeleton shape="cerchio" />
              <div className="scheletro-voce__testi">
                <Skeleton className="scheletro-barra--40" />
                <Skeleton shape="testo" />
              </div>
            </div>
          ))}
        </SkeletonGroup>
      </div>
    </main>
  );
}
