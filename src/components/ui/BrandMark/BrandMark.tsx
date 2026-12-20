export type BrandMarkName = "apple" | "google";

/*
 * The marks of the two sign-in providers, served by the app (A20 #888, S9:
 * no request to a site outside). Decorative: the name is in the text of the
 * button, so they are `aria-hidden`. 20 × 20 (`.marchio-fornitore`).
 *
 * Google keeps its own four colours in both themes, as its guidelines ask.
 * Apple takes the colour of the text of the button (`currentColor`).
 * Until the official Apple file is in the repository (specification 553 §1.4)
 * Apple uses the `apple` icon of the sprite and no sign is invented.
 */
const GOOGLE_PATHS = [
  {
    fill: "#EA4335",
    d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z",
  },
  {
    fill: "#4285F4",
    d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z",
  },
  {
    fill: "#FBBC05",
    d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z",
  },
  {
    fill: "#34A853",
    d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z",
  },
] as const;

export function BrandMark({ name }: { name: BrandMarkName }) {
  if (name === "google") {
    return (
      <svg
        className="marchio-fornitore marchio-fornitore--google"
        viewBox="0 0 48 48"
        aria-hidden="true"
        focusable="false"
      >
        {GOOGLE_PATHS.map((path) => (
          <path key={path.fill} fill={path.fill} d={path.d} />
        ))}
      </svg>
    );
  }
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
