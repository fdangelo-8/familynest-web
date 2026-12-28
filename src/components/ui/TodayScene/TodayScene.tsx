import { useId } from "react";
import { DayScene } from "./DayScene";
import {
  ACCESS_SCENE as S,
  TODAY_SCENE_COLORS,
  type SceneMoment,
} from "./palette";

/** The afternoon of «Pronto», over the evening of the light theme (A21 #554). */
function AccessDay() {
  const id = useId();
  const day = TODAY_SCENE_COLORS.pomeriggio;
  return (
    <g className="solo-chiaro scena__giorno" data-momento="giorno">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {day.sky.largo.map(([offset, color]) => (
            <stop key={offset} offset={offset} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <rect width="720" height="800" fill={`url(#${id})`} />
      <circle cx="560" cy="330" r="122" fill={day.sun} opacity="0.35" />
      <circle cx="560" cy="330" r="74" fill={day.sun} />
      <path d={S.hillBack} fill={day.hillBack} />
      <polygon points={S.roof} fill={S.roofColor} />
      <rect x="309" y="554" width="101" height="85" fill={day.house} />
      <rect x="344" y="582" width="32" height="31" fill={day.window} />
      <path d={S.hillFront} fill={day.hillFront} />
    </g>
  );
}

export type TodaySceneShape = "accesso" | "telefono" | "largo";
export type { SceneMoment };

/*
 * The colours live only inside the SVG (specification 553 §2.3, as in F6
 * #507), and are read from `./palette.ts`, the only file of the UI components
 * allowed to hold hex colours. The two themes are two groups of the same drawing; the shared
 * classes `.solo-chiaro` and `.solo-scuro` show one of them, with the same
 * rule as the rest of the app (`data-aspetto` first, then the system).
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

export type TodaySceneProps =
  | {
      /** The access pages: 720 × 800, fixed (evening in light, night in dark) */
      shape: "accesso";
      /**
       * `giorno` (A21 #554, «Pronto»): in light the afternoon comes over the
       * evening; in dark the night stays.
       */
      time?: "sera" | "giorno";
    }
  | {
      /**
       * Oggi (#507 F6): `"telefono"` 390 × 300, `"largo"` 768 × 300 for the
       * tablet. The light theme shows `moment`, the dark one always the night.
       */
      shape: "telefono" | "largo";
      moment: SceneMoment;
    };

/**
 * The scene of the app: the access pages (`shape="accesso"`) and Oggi (F6
 * #507, `DayScene`). See the two pictures for what each one draws.
 */
export function TodayScene(props: TodaySceneProps) {
  if (props.shape === "accesso") return <AccessScene time={props.time} />;
  return <DayScene shape={props.shape} moment={props.moment} />;
}

/**
 * The picture of the left half of the access pages (`.scena--accesso`): sky,
 * sun or moon, back hill, house, front hill. Fixed: evening in the light
 * theme and night in the dark one, at any hour, and it never moves. Always
 * decorative (`aria-hidden`), with no text, no image and nothing that takes
 * the focus. It fills its container and is cut at the sides (`slice`) with
 * the house at the bottom centre.
 */
function AccessScene({ time = "sera" }: { time?: "sera" | "giorno" }) {
  const shape: TodaySceneShape = "accesso";
  const id = useId();
  const skyLight = `${id}-cielo-chiaro`;
  const skyDark = `${id}-cielo-scuro`;
  const { light, dark } = S;
  return (
    <div className={`scena scena--${shape}`} aria-hidden="true">
      <svg
        viewBox={S.viewBox}
        preserveAspectRatio="xMidYMax slice"
        focusable="false"
      >
        <defs>
          <linearGradient id={skyLight} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={light.sky[0]} />
            <stop offset="0.25" stopColor={light.sky[1]} />
            <stop offset="0.5" stopColor={light.sky[2]} />
            <stop offset="0.7" stopColor={light.sky[3]} />
          </linearGradient>
          <linearGradient id={skyDark} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={dark.sky[0]} />
            <stop offset="0.6" stopColor={dark.sky[1]} />
          </linearGradient>
        </defs>
        <g className="solo-chiaro">
          <rect width="720" height="800" fill={`url(#${skyLight})`} />
          <circle cx="640" cy="549" r="122" fill={light.sun} opacity="0.35" />
          <circle cx="640" cy="549" r="74" fill={light.sun} />
          <path d={S.hillBack} fill={light.hillBack} />
          <polygon points={S.roof} fill={S.roofColor} />
          <rect x="309" y="554" width="101" height="85" fill={light.house} />
          <rect x="344" y="582" width="32" height="31" fill={light.window} />
          <path d={S.hillFront} fill={light.hillFront} />
        </g>
        {time === "giorno" ? <AccessDay /> : null}
        <g className="solo-scuro">
          <rect width="720" height="800" fill={`url(#${skyDark})`} />
          {STARS.map(([x, y], index) => (
            <circle
              key={`${x}-${y}`}
              cx={round(x * 1.85)}
              cy={round(y * 1.6)}
              r={STAR_RADIUS[index % 3]}
              fill={dark.star}
              opacity={STAR_OPACITY[index % 3]}
            />
          ))}
          <circle cx="470" cy="355" r="56" fill={dark.moon} />
          <circle cx="448" cy="344" r="50" fill={dark.moonShadow} />
          <path d={S.hillBack} fill={dark.hillBack} />
          <polygon points={S.roof} fill={S.roofColor} />
          <rect x="309" y="554" width="101" height="85" fill={dark.house} />
          <rect x="344" y="582" width="32" height="31" fill={dark.window} />
          <path d={S.hillFront} fill={dark.hillFront} />
        </g>
      </svg>
    </div>
  );
}
