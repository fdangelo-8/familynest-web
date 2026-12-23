import { cx } from "../cx";
import { SkeletonGroup } from "./Skeleton";

const ROWS = [0, 1, 2, 3] as const;

/**
 * The skeleton of Oggi (#507 F6, specification 507 §5, from `og1-12`): three
 * counters, the bar of the title and four rows (a circle and two bars). Same
 * measures as the real content of A1, which enters over it with only a fade
 * (`.entra-dissolvenza`). Inside `SkeletonGroup`: `aria-busy="true"` and the
 * hidden text «Caricamento in corso». Still with reduced motion.
 */
export function TodaySkeleton({
  className,
  "data-testid": testId,
}: {
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <SkeletonGroup
      className={cx("scheletro-oggi", className)}
      data-testid={testId}
    >
      <div className="scheletro-oggi__conti" aria-hidden="true">
        {ROWS.slice(0, 3).map((index) => (
          <div key={index} className="skeleton scheletro-oggi__conto" />
        ))}
      </div>
      <div className="skeleton scheletro-oggi__titolo" aria-hidden="true" />
      <div className="scheletro-oggi__righe" aria-hidden="true">
        {ROWS.map((index) => (
          <div key={index} className="scheletro-oggi__riga">
            <div className="skeleton scheletro-oggi__cerchio" />
            <div className="scheletro-oggi__barre">
              <div className="skeleton scheletro-oggi__barra" />
              <div className="skeleton scheletro-oggi__barra scheletro-oggi__barra--nota" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}
