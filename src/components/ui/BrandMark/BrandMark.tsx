export type BrandMarkName = "apple" | "google";

/*
 * The marks of the two sign-in providers, served by the app (A20 #888, S9:
 * no request to a site outside). Decorative: the name is in the text of the
 * button, so they are `aria-hidden`. 20 × 20 (`.marchio-fornitore`).
 *
 * Apple takes the colour of the text of the button (`currentColor`). Until the
 * official Apple file is in the repository (specification 553 §1.4) it uses the
 * `apple` icon of the sprite.
 *
 * Google has NO sign yet, as §1.4 says: the official package (signin-assets)
 * has only whole buttons, no bare «G», and the «G» may not be redrawn or
 * cropped. The button shows only its text, as in A22. When the file is added
 * it is used as it is, and the tests that count the Google sign change.
 */
export function BrandMark({ name }: { name: BrandMarkName }) {
  if (name === "google") return null;
  return (
    <svg
      className="marchio-fornitore marchio-fornitore--apple"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <use href="#i-apple" />
    </svg>
  );
}
