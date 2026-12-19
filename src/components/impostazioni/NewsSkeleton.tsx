import { SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "./messages/it";

/** Two releases with the shape of the real ones (§4 of the graphic specification). */
export function NewsSkeleton() {
  return (
    <SkeletonGroup label={it.loading}>
      <ol className="novita-uscite">
        {[0, 1].map((index) => (
          <li key={index} aria-hidden="true">
            <div className="skeleton novita-scheletro__mese" />
            <div className="novita-scheletro__riquadro">
              <div className="skeleton novita-scheletro__titolo" />
              <div className="skeleton novita-scheletro__testo" />
              <div className="skeleton novita-scheletro__testo novita-scheletro__testo--corto" />
              <div className="skeleton novita-scheletro__prova" />
            </div>
          </li>
        ))}
      </ol>
    </SkeletonGroup>
  );
}
