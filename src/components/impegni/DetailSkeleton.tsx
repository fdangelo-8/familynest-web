import { Skeleton } from "@/components/ui/Skeleton/Skeleton";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { it } from "@/lib/i18n/messages/it";

/**
 * The detail while the event is read: the shape of what comes (a title, the
 * day and three rows). `aria-busy` and the hidden «Caricamento in corso» tell
 * the screen readers.
 */
export function DetailSkeleton() {
  return (
    <div className="impegno" aria-busy="true" data-testid="impegno-scheletro">
      <VisuallyHidden>{it.loading}</VisuallyHidden>
      <Skeleton className="impegno__scheletro-titolo" />
      <Skeleton className="impegno__scheletro-quando" />
      <div className="impegno__scheletro-righe">
        {[0, 1, 2].map((index) => (
          <div key={index} className="impegno__scheletro-riga">
            <Skeleton />
            <Skeleton />
          </div>
        ))}
      </div>
    </div>
  );
}
