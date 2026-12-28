import { BRAND } from "@/lib/brand";

/*
 * Placeholder «5A» of the mark, from the four official SVGs of Fable (30/11):
 * `familynest-segno-*` (the sign alone) and `familynest-barra-intera-*` (the
 * sign and the lettering converted to paths). The colours are not written
 * here: the two strokes use `--color-logo-a` and `--color-logo-b` and the
 * lettering the colour of the text around, so the same markup serves the
 * light and the dark theme. The real logo replaces these paths in this file.
 */
const SIGN_ROOF = "M21 60V38a18 18 0 0 1 36 0v22";
const SIGN_SECOND = "M39 36v22a18 18 0 0 0 36 0V36";
const LETTERING_1 =
  "M38.21 19V11.01H36.52V9.5H38.21V8.45Q38.21 6.96 38.93 6.18Q39.65 5.41 41.12 5.41Q41.54 5.41 42.06 5.56Q42.57 5.71 43.1 5.96L42.44 7.33Q42.03 7.15 41.74 7.06Q41.45 6.98 41.24 6.98Q40.62 6.98 40.31 7.38Q40.01 7.79 40.01 8.65V9.5H42.64V11.01H40.01V19ZM47.02 19.23Q45.33 19.23 44.39 18.46Q43.45 17.7 43.45 16.32Q43.45 14.86 44.43 14.09Q45.4 13.31 47.16 13.31H49.7Q49.59 12.1 49.07 11.48Q48.54 10.86 47.49 10.86Q46.75 10.86 46.22 11.17Q45.68 11.47 45.32 12.11L43.73 11.51Q44.06 10.86 44.57 10.36Q45.08 9.85 45.8 9.56Q46.52 9.27 47.49 9.27Q48.85 9.27 49.74 9.8Q50.64 10.33 51.08 11.35Q51.52 12.36 51.51 13.83L51.48 19H49.82L49.75 17.78Q49.35 18.47 48.66 18.85Q47.97 19.23 47.02 19.23ZM47.18 17.68Q47.95 17.68 48.53 17.35Q49.1 17.02 49.42 16.43Q49.73 15.83 49.73 15.04V14.75H47.65Q46.35 14.75 45.81 15.15Q45.27 15.55 45.27 16.28Q45.27 16.94 45.77 17.31Q46.28 17.68 47.18 17.68ZM53.5 19V9.5H55.18L55.26 10.81Q55.7 10.06 56.39 9.66Q57.07 9.27 57.97 9.27Q59.1 9.27 59.9 9.79Q60.7 10.31 61.06 11.39Q61.48 10.36 62.24 9.82Q63.01 9.27 64.06 9.27Q65.67 9.27 66.58 10.33Q67.49 11.39 67.48 13.57V19H65.69V14.14Q65.69 12.85 65.42 12.17Q65.14 11.49 64.68 11.22Q64.22 10.96 63.62 10.95Q62.55 10.94 61.97 11.76Q61.39 12.57 61.39 14.07V19H59.59V14.14Q59.59 12.85 59.32 12.17Q59.05 11.49 58.59 11.22Q58.12 10.96 57.52 10.95Q56.46 10.94 55.87 11.76Q55.29 12.57 55.29 14.07V19ZM69.59 19V9.5H71.38V19ZM70.5 7.48Q70.06 7.48 69.74 7.15Q69.41 6.82 69.41 6.39Q69.41 5.94 69.74 5.62Q70.06 5.3 70.5 5.3Q70.95 5.3 71.27 5.62Q71.58 5.94 71.58 6.39Q71.58 6.82 71.27 7.15Q70.95 7.48 70.5 7.48ZM73.74 19V5.7H75.53V19ZM78.9 23.03Q78.49 23.03 77.98 22.87Q77.47 22.72 76.95 22.47L77.62 20.99Q78.03 21.18 78.34 21.28Q78.65 21.37 78.85 21.37Q79.33 21.37 79.66 21.11Q79.99 20.85 80.19 20.37L80.78 18.95L76.64 9.5H78.57L81.64 16.87L84.67 9.5H86.61L82.12 20.18Q81.75 21.06 81.35 21.7Q80.95 22.34 80.38 22.68Q79.8 23.03 78.9 23.03Z";
const LETTERING_2 =
  "M87.42 19V9.5H90.22L90.33 10.72Q90.79 10.02 91.48 9.65Q92.17 9.27 93.02 9.27Q94.17 9.27 94.94 9.73Q95.72 10.2 96.12 11.15Q96.51 12.1 96.5 13.59V19H93.54V14.14Q93.54 13.38 93.37 12.94Q93.2 12.49 92.88 12.28Q92.56 12.07 92.11 12.05Q91.26 12.02 90.82 12.51Q90.38 13 90.38 13.98V19ZM102.56 19.23Q101.08 19.23 99.94 18.6Q98.8 17.96 98.16 16.84Q97.51 15.72 97.51 14.25Q97.51 12.78 98.16 11.66Q98.81 10.54 99.96 9.9Q101.1 9.27 102.59 9.27Q103.95 9.27 105.04 9.92Q106.12 10.56 106.76 11.84Q107.39 13.12 107.39 15.01H100.59Q100.69 15.84 101.26 16.32Q101.83 16.81 102.64 16.81Q103.34 16.81 103.82 16.49Q104.3 16.18 104.49 15.69L107.12 16.6Q106.75 17.49 106.05 18.08Q105.36 18.67 104.46 18.95Q103.56 19.23 102.56 19.23ZM100.67 13.03H104.3Q104.22 12.47 103.93 12.14Q103.65 11.81 103.27 11.66Q102.89 11.51 102.51 11.51Q102.14 11.51 101.74 11.66Q101.35 11.8 101.05 12.13Q100.75 12.46 100.67 13.03ZM111.92 19.23Q110.99 19.23 110.18 18.96Q109.37 18.69 108.78 18.18Q108.18 17.68 107.9 16.96L110.33 15.93Q110.58 16.42 111.02 16.65Q111.45 16.89 111.92 16.89Q112.38 16.89 112.65 16.73Q112.92 16.58 112.92 16.28Q112.92 15.98 112.64 15.81Q112.37 15.64 111.86 15.51L111.03 15.3Q109.71 14.96 109 14.17Q108.28 13.38 108.28 12.33Q108.28 10.87 109.29 10.07Q110.29 9.27 112.08 9.27Q113.09 9.27 113.86 9.54Q114.63 9.81 115.15 10.3Q115.67 10.78 115.91 11.42L113.55 12.4Q113.42 12.02 113.01 11.81Q112.59 11.61 112.11 11.61Q111.69 11.61 111.46 11.79Q111.23 11.98 111.23 12.27Q111.23 12.51 111.5 12.67Q111.78 12.83 112.31 12.97L113.31 13.21Q114.22 13.43 114.82 13.9Q115.42 14.36 115.73 14.99Q116.04 15.61 116.04 16.31Q116.04 17.2 115.51 17.86Q114.99 18.52 114.06 18.87Q113.13 19.23 111.92 19.23ZM121.22 19.23Q119.55 19.23 118.72 18.42Q117.88 17.61 117.88 16.11V11.99H116.41V9.5H117.88V6.54H120.85V9.5H123.02V11.99H120.85V15.37Q120.85 15.94 121.06 16.21Q121.27 16.48 121.71 16.48Q121.88 16.48 122.1 16.39Q122.33 16.3 122.52 16.17L123.54 18.34Q123.09 18.71 122.46 18.97Q121.83 19.23 121.22 19.23Z";

/**
 * The written mark: «family» (400) and «nest» (700), in the colour of the text
 * around it, so it works on light and dark backgrounds. The accessible name is
 * the full product name, not the lowercase mark. Size comes from the place
 * where it is used.
 *
 * `mark="barra"` is for the sidebar of the shell: instead of the written
 * words it draws the placeholder 5A as two images, the sign with the
 * lettering (full bar) and the sign alone (bar of icons); CSS shows one of the
 * two. `mark="pila"` is the sign above the written name, for the splash (#507):
 * the two strokes can draw themselves, and the name is a block of its own that
 * the splash shows after them. `mark="accesso"` is the mark of the access pages
 * (A20 #553, spec §2.2.1): the sign and the letters are two drawings, because
 * their ratio is not the one of the full bar. None is a link and none takes
 * the focus.
 */
export function Brand({
  mark,
  draw = false,
}: {
  mark?: "barra" | "pila" | "accesso";
  /**
   * The two strokes get `pathLength="101"` so the entrance of the access page
   * can draw them (#903). Only that entrance asks: the other marks stay as
   * they were.
   */
  draw?: boolean;
}) {
  const length = draw || mark === "pila" ? "101" : undefined;
  if (mark === "pila") {
    return (
      <span
        className="marchio marchio--pila"
        role="img"
        aria-label={BRAND.full}
      >
        <svg
          className="marchio__segno"
          viewBox="15.5 14.5 65 67"
          aria-hidden="true"
          focusable="false"
        >
          <path className="marchio__tetto" d={SIGN_ROOF} pathLength={length} />
          <path
            className="marchio__secondo"
            d={SIGN_SECOND}
            pathLength={length}
          />
        </svg>
        <span className="marchio__nome">
          <span className="marchio__famiglia">{BRAND.wordmark.family}</span>
          <span className="marchio__nido">{BRAND.wordmark.nest}</span>
        </span>
      </span>
    );
  }
  const lettering = draw ? (
    // Sign-in page on the phone: the same lettering as real text in Figtree,
    // so the written mark stays readable as «family» (400) and «nest» (700)
    // (#502). Positions and sizes are those of the drawing, in its units.
    <>
      <text
        className="marchio__lettere marchio__famiglia"
        x="36.5"
        y="19"
        fontSize="18.6"
        textLength="50.1"
        lengthAdjust="spacingAndGlyphs"
      >
        {BRAND.wordmark.family}
      </text>
      <text
        className="marchio__lettere marchio__nido"
        x="87.2"
        y="19"
        fontSize="18.6"
        textLength="36.4"
        lengthAdjust="spacingAndGlyphs"
      >
        {BRAND.wordmark.nest}
      </text>
    </>
  ) : (
    <>
      <path className="marchio__lettere" d={LETTERING_1} />
      <path className="marchio__lettere" d={LETTERING_2} />
    </>
  );
  if (mark === "accesso") {
    return (
      <span
        className="marchio marchio--accesso"
        role="img"
        aria-label={BRAND.full}
      >
        {/* The group in the units of the spec, one per pixel: 139.4 × 26, the
            sign 25.22 wide, 16 of space, the letters 98.18 × 20 at the bottom */}
        <svg
          className="marchio__intero"
          viewBox="0 0 139.4 26"
          aria-hidden="true"
          focusable="false"
        >
          <svg
            className="marchio__segno"
            x="0"
            y="0"
            width="25.22"
            height="26"
            viewBox="15.5 14.5 65 67"
          >
            <path
              className="marchio__tetto"
              d={SIGN_ROOF}
              pathLength={length}
            />
            <path
              className="marchio__secondo"
              d={SIGN_SECOND}
              pathLength={length}
            />
          </svg>
          <svg
            className="marchio__parole"
            x="41.22"
            y="6"
            width="98.18"
            height="20"
            viewBox="36.52 5.3 87.02 17.73"
          >
            {lettering}
          </svg>
        </svg>
      </span>
    );
  }
  if (mark === "barra") {
    return (
      <span
        className="marchio marchio--segno"
        role="img"
        aria-label={BRAND.full}
      >
        <svg
          className="marchio__intero"
          viewBox="0 0 123.74 26"
          aria-hidden="true"
          focusable="false"
        >
          <g transform="scale(0.270833)">
            <path
              className="marchio__tetto"
              d={SIGN_ROOF}
              pathLength={length}
            />
            <path
              className="marchio__secondo"
              d={SIGN_SECOND}
              pathLength={length}
            />
          </g>
          {lettering}
        </svg>
        <svg
          className="marchio__segno"
          viewBox="15.5 14.5 65 67"
          aria-hidden="true"
          focusable="false"
        >
          <path className="marchio__tetto" d={SIGN_ROOF} pathLength={length} />
          <path
            className="marchio__secondo"
            d={SIGN_SECOND}
            pathLength={length}
          />
        </svg>
      </span>
    );
  }
  return (
    <span
      className="marchio marchio--scritta"
      role="img"
      aria-label={BRAND.full}
    >
      <span className="marchio__famiglia">{BRAND.wordmark.family}</span>
      <span className="marchio__nido">{BRAND.wordmark.nest}</span>
    </span>
  );
}
