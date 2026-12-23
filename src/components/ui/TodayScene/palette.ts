/*
 * Colours and shapes of the picture of the access pages (`TodayScene
 * shape="accesso"`, specification 553 §2.3 and 634 §6). They are not part of
 * the token palette: the colours of a picture live only in the picture. This
 * is the one declared exception to «no hand-written colours»: hex only, only
 * in this folder (decision on #903, checked by `design-system-static` CA-10).
 */

export const ACCESS_SCENE = {
  viewBox: "0 0 720 800",
  hillBack: "M0 556 C120 538 240 540 330 558 S560 640 720 616 V800 H0 Z",
  hillFront: "M0 662 C180 640 420 650 560 680 S680 700 720 690 V800 H0 Z",
  roof: "288,554 360,486 432,554",
  roofColor: "#0D363D",
  light: {
    sky: ["#3F4A86", "#765981", "#965F71", "#81595E"],
    sun: "#B7A583",
    hillBack: "#31515E",
    house: "#869191",
    window: "#89856D",
    hillFront: "#1B3C47",
  },
  dark: {
    sky: ["#091C35", "#122D43"],
    moon: "#EEF2F7",
    moonShadow: "#10293F",
    star: "#E8EEF6",
    hillBack: "#14333F",
    house: "#778A8F",
    window: "#86856D",
    hillFront: "#0E2C35",
  },
} as const;

/*
 * The picture of Oggi (`TodayScene shape="telefono"` and `"largo"`, F6 #507,
 * graphic specification 507 §A): sky, sun or moon with the stars, two hills,
 * the house with its roof and window. Same rule as above: hex only, only in
 * this folder (decision on #903, valid for F6 too). Night from `tavolozza.md`
 * §4 (criterion F6-2); afternoon from the same palette; evening measured on
 * `og1-06`; morning derived (D-F6-2).
 */
export const TODAY_ROOF_COLOR = "#0F3D44";

export type SceneMoment = "mattina" | "pomeriggio" | "sera" | "notte";

export type SceneShapeName = "telefono" | "largo";

type SceneMeasures = {
  viewBox: string;
  /** Width of the viewBox (the height is 300) */
  width: number;
  hillBack: string;
  hillFront: string;
  roof: string;
  house: { x: number; y: number; width: number; height: number };
  window: { x: number; y: number; width: number; height: number };
  /** Sun: radius of the disc and of the halo (halo opacity 0.35) */
  sun: { radius: number; halo: number };
  /** Centre of the sun, by moment, and of the moon at night */
  sunAt: Record<"mattina" | "pomeriggio" | "sera", readonly [number, number]>;
  moonAt: readonly [number, number];
  /** The 14 stars: x and y of the telephone, then stretched */
  starScale: { x: number; y: number; dy: number };
};

export const SCENE_MEASURES: Record<SceneShapeName, SceneMeasures> = {
  telefono: {
    viewBox: "0 0 390 300",
    width: 390,
    hillBack: "M0 256 C70 224 140 222 210 248 S330 276 390 250 V300 H0 Z",
    hillFront: "M0 286 C80 266 160 270 240 285 S340 296 390 274 V300 H0 Z",
    roof: "168,231 195,206 222,231",
    house: { x: 176, y: 231, width: 38, height: 33 },
    window: { x: 189, y: 242, width: 12, height: 11 },
    sun: { radius: 28, halo: 46 },
    sunAt: { mattina: [95, 228], pomeriggio: [232, 172], sera: [300, 230] },
    moonAt: [238, 165],
    starScale: { x: 1, y: 1, dy: 0 },
  },
  largo: {
    viewBox: "0 0 768 300",
    width: 768,
    hillBack: "M0 226 C80 214 200 200 330 210 S600 250 768 232 V300 H0 Z",
    hillFront: "M0 258 C120 246 260 246 400 256 S640 272 768 258 V300 H0 Z",
    roof: "343,191 384,153 425,191",
    house: { x: 355, y: 191, width: 57, height: 49 },
    window: { x: 375, y: 207, width: 18, height: 18 },
    sun: { radius: 32, halo: 54 },
    sunAt: { mattina: [190, 150], pomeriggio: [522, 103], sera: [600, 170] },
    moonAt: [522, 103],
    starScale: { x: 1.97, y: 1, dy: -50 },
  },
};

/** Moon: radius 20, and the shadow that makes it a crescent (radius 18) */
export const MOON = {
  radius: 20,
  shadowRadius: 18,
  shadowShift: [-8, -4],
} as const;

/** A colour of the sky and where it is, from the top (0) to the bottom (1) */
type SkyStop = readonly [offset: number, color: string];
type Sky = Record<SceneShapeName, ReadonlyArray<SkyStop>>;

/** Two colours from top to bottom, the same in both shapes */
function plainSky(top: string, bottom: string): Sky {
  const stops: ReadonlyArray<SkyStop> = [
    [0, top],
    [1, bottom],
  ];
  return { telefono: stops, largo: stops };
}

/*
 * The evening has three colours, measured on `og1-06`: violet at the top of
 * what is seen, the pink at 125 px and the peach behind the hill at 165 px. In
 * the telephone drawing the picture that is seen starts at y 88 of 300 (box
 * 390 × 212); in the wide one it starts at 0, so only the pink keeps its share.
 */
const EVENING_SKY: Sky = {
  telefono: [
    [88 / 300, "#6D5681"],
    [213 / 300, "#CA707A"],
    [253 / 300, "#D88780"],
  ],
  largo: [
    [0, "#6D5681"],
    [192 / 300, "#CA707A"],
    [253 / 300, "#D88780"],
  ],
};

type DayColors = {
  sky: Sky;
  sun: string;
  hillBack: string;
  hillFront: string;
  house: string;
  window: string;
};

export const TODAY_SCENE_COLORS: Record<SceneMoment, DayColors> & {
  notte: DayColors & { moon: string; moonShadow: string; star: string };
} = {
  mattina: {
    sky: plainSky("#BFE3F2", "#F8E6D8"),
    sun: "#FFF4C8",
    hillBack: "#7FC3B5",
    hillFront: "#4FA394",
    house: "#FFFFFF",
    window: "#CFE3EE",
  },
  pomeriggio: {
    sky: plainSky("#86C8EE", "#DDF0F8"),
    sun: "#FFF4C8",
    hillBack: "#7FC3B5",
    hillFront: "#4FA394",
    house: "#FFFFFF",
    window: "#CFE3EE",
  },
  sera: {
    sky: EVENING_SKY,
    sun: "#FFD9A6",
    hillBack: "#5C7E90",
    hillFront: "#3C6072",
    house: "#E9E2DC",
    window: "#FFDFA8",
  },
  notte: {
    sky: plainSky("#081A33", "#1E3A5C"),
    sun: "#EEF2F7",
    hillBack: "#1F3F50",
    hillFront: "#16303E",
    house: "#C9D3DA",
    window: "#FFDFA8",
    moon: "#EEF2F7",
    moonShadow: "#0C2140",
    star: "#E8EEF6",
  },
};

/** The 14 stars of the telephone (viewBox 390 × 300) */
export const TODAY_STARS: ReadonlyArray<readonly [number, number]> = [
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
export const TODAY_STAR_RADIUS = [0.8, 1, 1.3] as const;
export const TODAY_STAR_OPACITY = [0.42, 0.65, 0.89] as const;
