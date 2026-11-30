import { BRAND } from "@/lib/brand";

/**
 * The mark of the product (provisional «5A» sign): two round-ended strokes
 * that interlock, the roof in `--color-logo-a` and the second stroke in
 * `--color-logo-b`, with a 1 px gap of the bar's colour where it passes over
 * the roof. The paths are the ones traced from the board by the designer
 * (docs/specifiche/506-guscio-navigazione-grafica.md §2); the exact vector
 * comes from Fable and replaces them here, in this one place.
 */
function BrandMark() {
  return (
    <svg
      className="marchio__segno"
      viewBox="0 0 18 18"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="marchio__segno-tetto"
        d="M1.75 11.25V5.75a4 4 0 0 1 8 0v5.5"
      />
      <path
        className="marchio__segno-stacco"
        d="M6.25 6.25v5.25a4.25 4.25 0 0 0 8.5 0V6.25"
      />
      <path
        className="marchio__segno-secondo"
        d="M6.25 6.25v5.25a4.25 4.25 0 0 0 8.5 0V6.25"
      />
    </svg>
  );
}

/**
 * The written mark: «family» (400) and «nest» (700), in the colour of the text
 * around it, so it works on light and dark backgrounds. The accessible name is
 * the full product name, not the lowercase mark. Size comes from the place
 * where it is used.
 *
 * `mark` draws the sign of the mark before the words (the sidebar of the
 * shell; the narrow sidebar hides the words with CSS and keeps only the
 * sign). Elsewhere the mark stays the written one. The sign is not a link and
 * takes no focus.
 */
export function Brand({ mark = false }: { mark?: boolean }) {
  return (
    <span
      className="marchio marchio--scritta"
      role="img"
      aria-label={BRAND.full}
    >
      {mark ? <BrandMark /> : null}
      <span className="marchio__famiglia">{BRAND.wordmark.family}</span>
      <span className="marchio__nido">{BRAND.wordmark.nest}</span>
    </span>
  );
}
