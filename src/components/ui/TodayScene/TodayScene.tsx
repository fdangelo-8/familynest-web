import { useId } from "react";

export type TodaySceneShape = "accesso";

/*
 * The colours live only inside the SVG (specification 553 §2.3, as in F6
 * #507): the pictures are not part of the token palette. The two themes are
 * two groups of the same drawing; the shared classes `.solo-chiaro` and
 * `.solo-scuro` show one of them, with the same rule as the rest of the app
 * (`data-aspetto` first, then the system).
 */

// The 14 stars of F6 (viewBox 390 × 300), stretched here by 1.85 × 1.6.
const STARS: ReadonlyArray<readonly [number, number]> = [
  [71, 90],
  [365, 95],
  [289, 104],
  [193, 109],
  [293, 113],
  [92, 120],
  [350, 121],
  [191, 130],
  [39, 134],
  [134, 134],
  [230, 140],
  [290, 141],
  [166, 149],
  [275, 159],
];
const STAR_RADIUS = [0.8, 1, 1.3] as const;
const STAR_OPACITY = [0.42, 0.65, 0.89] as const;

const round = (value: number) => Math.round(value * 10) / 10;

const HILL_BACK = "M0 556 C120 538 240 540 330 558 S560 640 720 616 V800 H0 Z";
const HILL_FRONT = "M0 662 C180 640 420 650 560 680 S680 700 720 690 V800 H0 Z";
const ROOF = "288,554 360,486 432,554";

export type TodaySceneProps = {
  /** Only `"accesso"` for now (720 × 800); F6 (#507) adds the others */
  shape: TodaySceneShape;
};

/**
 * The picture of the left half of the access pages (`.scena--accesso`): sky,
 * sun or moon, back hill, house, front hill. Fixed: evening in the light
 * theme and night in the dark one, at any hour, and it never moves. Always
 * decorative (`aria-hidden`), with no text, no image and nothing that takes
 * the focus. It fills its container and is cut at the sides (`slice`) with
 * the house at the bottom centre.
 */
export function TodayScene({ shape }: TodaySceneProps) {
  const id = useId();
  const skyLight = `${id}-cielo-chiaro`;
  const skyDark = `${id}-cielo-scuro`;
  return (
    <div className={`scena scena--${shape}`} aria-hidden="true">
      <svg
        viewBox="0 0 720 800"
        preserveAspectRatio="xMidYMax slice"
        focusable="false"
      >
        <defs>
          <linearGradient id={skyLight} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3F4A86" />
            <stop offset="0.25" stopColor="#765981" />
            <stop offset="0.5" stopColor="#965F71" />
            <stop offset="0.7" stopColor="#81595E" />
          </linearGradient>
          <linearGradient id={skyDark} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#091C35" />
            <stop offset="0.6" stopColor="#122D43" />
          </linearGradient>
        </defs>
        <g className="solo-chiaro">
          <rect width="720" height="800" fill={`url(#${skyLight})`} />
          <circle cx="640" cy="549" r="122" fill="#B7A583" opacity="0.35" />
          <circle cx="640" cy="549" r="74" fill="#B7A583" />
          <path d={HILL_BACK} fill="#31515E" />
          <polygon points={ROOF} fill="#0D363D" />
          <rect x="309" y="554" width="101" height="85" fill="#869191" />
          <rect x="344" y="582" width="32" height="31" fill="#89856D" />
          <path d={HILL_FRONT} fill="#1B3C47" />
        </g>
        <g className="solo-scuro">
          <rect width="720" height="800" fill={`url(#${skyDark})`} />
          {STARS.map(([x, y], index) => (
            <circle
              key={`${x}-${y}`}
              cx={round(x * 1.85)}
              cy={round(y * 1.6)}
              r={STAR_RADIUS[index % 3]}
              fill="#E8EEF6"
              opacity={STAR_OPACITY[index % 3]}
            />
          ))}
          <circle cx="470" cy="355" r="56" fill="#EEF2F7" />
          <circle cx="448" cy="344" r="50" fill="#10293F" />
          <path d={HILL_BACK} fill="#14333F" />
          <polygon points={ROOF} fill="#0D363D" />
          <rect x="309" y="554" width="101" height="85" fill="#778A8F" />
          <rect x="344" y="582" width="32" height="31" fill="#86856D" />
          <path d={HILL_FRONT} fill="#0E2C35" />
        </g>
      </svg>
    </div>
  );
}
