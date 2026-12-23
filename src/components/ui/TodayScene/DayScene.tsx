"use client";

import { useEffect, useId, useState } from "react";
import {
  MOON,
  SCENE_MEASURES,
  TODAY_ROOF_COLOR,
  TODAY_SCENE_COLORS,
  TODAY_STARS,
  TODAY_STAR_OPACITY,
  TODAY_STAR_RADIUS,
  type SceneMoment,
  type SceneShapeName,
} from "./palette";

const round = (value: number) => Math.round(value * 10) / 10;

/** Length of the cross-fade between two moments: `--durata-ampia` */
const CHANGE_MS = 600;

type PictureProps = {
  shape: SceneShapeName;
  moment: SceneMoment;
  gradientId: string;
};

/**
 * One picture of the scene, in drawing order: sky, sun or moon with the
 * stars, back hill, house, front hill. The colours are the ones of
 * `palette.ts`; nothing here is a token (decision on #903).
 */
function Picture({ shape, moment, gradientId }: PictureProps) {
  const measures = SCENE_MEASURES[shape];
  const colors = TODAY_SCENE_COLORS[moment];
  const { house, window: win } = measures;
  return (
    <svg
      viewBox={measures.viewBox}
      preserveAspectRatio="xMidYMax slice"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          {colors.sky[shape].map(([offset, color]) => (
            <stop key={offset} offset={offset} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <rect width={measures.width} height="300" fill={`url(#${gradientId})`} />
      {moment === "notte" ? (
        <Night shape={shape} />
      ) : (
        <Sun shape={shape} moment={moment} />
      )}
      <path d={measures.hillBack} fill={colors.hillBack} />
      <polygon points={measures.roof} fill={TODAY_ROOF_COLOR} />
      <rect
        x={house.x}
        y={house.y}
        width={house.width}
        height={house.height}
        fill={colors.house}
      />
      <rect
        x={win.x}
        y={win.y}
        width={win.width}
        height={win.height}
        fill={colors.window}
      />
      <path d={measures.hillFront} fill={colors.hillFront} />
      {shape === "telefono" ? (
        // The front hill goes on under the drawing: it is seen only where the
        // page lets the picture overflow (A1c, #1007, under the sheet).
        <rect
          y="299"
          width={measures.width}
          height="60"
          fill={colors.hillFront}
        />
      ) : null}
    </svg>
  );
}

function Sun({
  shape,
  moment,
}: {
  shape: SceneShapeName;
  moment: Exclude<SceneMoment, "notte">;
}) {
  const measures = SCENE_MEASURES[shape];
  const [cx, cy] = measures.sunAt[moment];
  const color = TODAY_SCENE_COLORS[moment].sun;
  return (
    <>
      <circle
        cx={cx}
        cy={cy}
        r={measures.sun.halo}
        fill={color}
        opacity="0.35"
      />
      <circle cx={cx} cy={cy} r={measures.sun.radius} fill={color} />
    </>
  );
}

function Night({ shape }: { shape: SceneShapeName }) {
  const measures = SCENE_MEASURES[shape];
  const night = TODAY_SCENE_COLORS.notte;
  const [mx, my] = measures.moonAt;
  const { x, y, dy } = measures.starScale;
  return (
    <>
      {TODAY_STARS.map(([sx, sy], index) => (
        <circle
          key={`${sx}-${sy}`}
          cx={round(sx * x)}
          cy={round(sy * y + dy)}
          r={TODAY_STAR_RADIUS[index % 3]}
          fill={night.star}
          opacity={TODAY_STAR_OPACITY[index % 3]}
        />
      ))}
      <circle cx={mx} cy={my} r={MOON.radius} fill={night.moon} />
      <circle
        cx={mx + MOON.shadowShift[0]}
        cy={my + MOON.shadowShift[1]}
        r={MOON.shadowRadius}
        fill={night.moonShadow}
      />
    </>
  );
}

export type DaySceneProps = {
  shape: SceneShapeName;
  moment: SceneMoment;
};

/**
 * The scene of Oggi (F6 #507, graphic specification 507 §4 and §A): «la
 * casa», decorative (`aria-hidden`), with no text and nothing that takes the
 * focus. It fills its container (`xMidYMax slice`); the page decides the size.
 *
 * Two containers: `.solo-chiaro` with the scene of `moment` and `.solo-scuro`
 * with the night, each with its `data-momento`; the moment shown is the one of
 * the container that is visible. When `moment` changes, the new picture comes
 * in over the old one with an opacity of `--durata-ampia`, and the old one
 * leaves when it is done; with reduced motion the change is sharp (CSS). A
 * change of theme has no transition.
 */
export function DayScene({ shape, moment }: DaySceneProps) {
  const id = useId();
  const [shown, setShown] = useState(moment);
  const [leaving, setLeaving] = useState<SceneMoment | null>(null);
  const [changed, setChanged] = useState(false);

  // A new moment: the old picture stays under the new one until it is done
  if (moment !== shown) {
    setLeaving(shown);
    setShown(moment);
    setChanged(true);
  }
  useEffect(() => {
    if (leaving === null) return;
    const timer = window.setTimeout(() => setLeaving(null), CHANGE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, shown]);

  return (
    <div
      className={`scena scena--${shape}`}
      data-testid="scena"
      aria-hidden="true"
    >
      <div
        className="scena__strato solo-chiaro"
        data-momento={shown}
        aria-hidden="true"
      >
        {leaving !== null ? (
          <div className="scena__quadro" key={leaving}>
            <Picture
              shape={shape}
              moment={leaving}
              gradientId={`${id}-${leaving}`}
            />
          </div>
        ) : null}
        <div
          className={
            changed ? "scena__quadro scena__quadro--entra" : "scena__quadro"
          }
          key={shown}
        >
          <Picture shape={shape} moment={shown} gradientId={`${id}-${shown}`} />
        </div>
      </div>
      <div
        className="scena__strato solo-scuro"
        data-momento="notte"
        aria-hidden="true"
      >
        <div className="scena__quadro">
          <Picture shape={shape} moment="notte" gradientId={`${id}-scuro`} />
        </div>
      </div>
    </div>
  );
}
