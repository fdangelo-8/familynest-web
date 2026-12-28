import { cx } from "@/components/ui/cx";
import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";
import { t } from "@/lib/i18n";
import { it } from "./messages/it";
import { placeClasses } from "./model";
import type { SchoolBand as Band } from "./school";

/**
 * «Scuola» behind the blocks of a child's column (risposta 195). Background
 * only: no link, no focus, no click.
 */
export function SchoolBand({
  name,
  colorClass,
  band,
}: {
  name: string;
  colorClass: string;
  /** Undefined: no school for this column, nothing is drawn */
  band: Band | undefined;
}) {
  if (!band) return null;
  return (
    <div
      className={cx(
        "fascia-scuola col-1 largo-1",
        colorClass,
        placeClasses(band.from, band.to),
      )}
    >
      <span aria-hidden="true" className="fascia-scuola__testo">
        <span>{band.range}</span>
        <span className="fascia-scuola__titolo">{it.school}</span>
      </span>
      <VisuallyHidden>
        {t(it.schoolName, { name, time: band.range })}
      </VisuallyHidden>
    </div>
  );
}
