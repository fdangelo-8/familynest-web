import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { messages } from "@/lib/brand";

/** The title and the line under it are data; the title of the section is not. */
export default function Loading() {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--collegati">
      <SkeletonGroup className="collegati">
        <Skeleton shape="titolo" className="collegati__titolo-scheletro" />
        <Skeleton shape="testo" className="collegati__frase" />
        <h2 className="collegati__sezione collegati__gruppo">
          {messages.calendariCollegati.calendarsSection}
        </h2>
        {[0, 1, 2].map((row) => (
          <div className="scheletro-voce collegati__riga-scheletro" key={row}>
            <Skeleton shape="cerchio" />
            <div className="scheletro-voce__testi">
              <Skeleton className="scheletro-barra--55" />
              <Skeleton shape="testo" />
            </div>
            <Skeleton className="collegati__capsula" />
          </div>
        ))}
      </SkeletonGroup>
    </main>
  );
}
