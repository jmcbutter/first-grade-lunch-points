export type SwoleScreenMode = "arrival" | "action";

export type SwolePoseName =
  | "closed"
  | "open"
  | "power-up"
  | "gulp"
  | "windup"
  | "punch"
  | "throw"
  | "victory";

export type SwolePoseAsset = {
  src: string;
  width: number;
  height: number;
  visualScale: number;
  /**
   * The feature this pose lines up on, in source pixels across the canvas.
   * A costume that stays upright anchors on its head so the face holds still;
   * one that tumbles anchors on the middle of its artwork instead, because a
   * cartwheel pivoting around its head reads as broken. Read both with
   * `node scripts/measure-swole-art.mjs <file>`.
   */
  anchorCenterX: number;
  /**
   * Source pixels of horizontal nudge that put this pose's anchor back on the
   * Beary's shared centre line once `visualScale` has been applied.
   */
  registrationOffsetX: number;
};

export type SwolePoseWindow = {
  pose: SwolePoseName;
  startPercent: number;
  endPercent: number;
};

/**
 * Teachers pick which Swole Beary the board shows. Every Beary answers to the
 * same eight pose names so the scene, the CSS pose classes and the star-catch
 * timing stay shared; only the artwork behind each pose changes.
 */
export type SwoleBearyName = "classic" | "cheer" | "band" | "football";

export type SwoleBearyVisuals = {
  growth: number;
  frameScale: number;
  mouthOffsetX: number;
  mouthDistanceFromBottom: number;
  sceneOffsetX: number;
};

/**
 * One free waypoint of the roaming celebration. `x` and `y` are fractions of the
 * viewport, `scaleOffset` is added to the scene's fitted scale, and `rotate` is
 * degrees of tilt. The four steps fall either side of the fixed catch-and-throw
 * waypoints, which is where a costume's flight path gets its character.
 *
 * `y` is the figure's bottom edge, and the figure stands roughly
 * `207px * (screenScale + scaleOffset)` tall above it. Sweeping past a corner
 * with the head overhanging the viewport is the established look, but keep a
 * costume drawn on a tall canvas lower than Classic: his landscape artwork
 * leaves empty space at the top of the frame that the portrait ones do not.
 */
export type SwoleMotionStep = {
  x: number;
  y: number;
  scaleOffset: number;
  rotate: number;
};

export type SwoleBearyMotion = {
  /** Two waypoints before the catch, then two after the throw. */
  roam: readonly [SwoleMotionStep, SwoleMotionStep, SwoleMotionStep, SwoleMotionStep];
  /** How Beary sinks and tilts while the star goes down, at the 45% waypoint. */
  settle: { dropPx: number; scaleOffset: number; rotate: number };
  /** How Beary is shaped at the 58% waypoint, where the star is let go. */
  release: { scaleOffset: number; rotate: number };
  /**
   * An optional waypoint at 52%, between the swallow and the throw, for a
   * costume whose artwork does something of its own on the way — a flip, say.
   * Leave it out and Beary simply carries on in a straight line, which is what
   * every costume did before the field existed.
   */
  midFlight?: SwoleMotionStep;
  /** The two vertical nudges of the arrival power-up, in pixels. */
  arrivalHopPx: readonly [number, number];
};

export type SwoleBearyDefinition = {
  name: SwoleBearyName;
  label: string;
  description: string;
  /** Still artwork for the teacher's picker. */
  portrait: { src: string; width: number; height: number };
  /**
   * The two frames the sidebar figure flips between while Beary chomps. They are
   * chosen for a steady head position rather than copied from the pose manifest,
   * because the sidebar figure has no per-frame registration offset.
   */
  stageFrames: {
    closed: { src: string; width: number; height: number };
    open: { src: string; width: number; height: number };
  };
  visuals: SwoleBearyVisuals;
  motion: SwoleBearyMotion;
  poses: Record<SwolePoseName, SwolePoseAsset>;
  timelines: Record<SwoleScreenMode, readonly SwolePoseWindow[]>;
};

export const SWOLE_POSE_NAMES = [
  "closed",
  "open",
  "power-up",
  "gulp",
  "windup",
  "punch",
  "throw",
  "victory",
] as const satisfies readonly SwolePoseName[];

export const SWOLE_BEARY_ORDER = [
  "classic",
  "cheer",
  "band",
  "football",
] as const satisfies readonly SwoleBearyName[];

export const DEFAULT_SWOLE_BEARY: SwoleBearyName = "classic";

export function isSwoleBeary(value: unknown): value is SwoleBearyName {
  return typeof value === "string"
    && SWOLE_BEARY_ORDER.includes(value as SwoleBearyName);
}

export function normalizeSwoleBeary(value: unknown): SwoleBearyName {
  return isSwoleBeary(value) ? value : DEFAULT_SWOLE_BEARY;
}

// The screen choreography lives in CSS, so every Beary shares the scene length
// and the waypoints the roam and star-flight keyframes already depend on: the
// catch at 33.1%, the swallow at 45% and the throw at 58%. Beary holds still
// between the first two while the caught star rides his mouth, so a costume
// whose frames carry their mouths in different places must hold one frame
// across that whole span or the star will come loose.
export const SWOLE_POSE_SCENE_MS: Record<SwoleScreenMode, number> = {
  arrival: 3100,
  action: 3800,
};

const CLASSIC_SPRITE = { width: 1536, height: 1536 } as const;
const BASE_ART = { width: 1122, height: 1402 } as const;
const CHEER_SPRITE = { width: 1122, height: 1402 } as const;
const BAND_SPRITE = { width: 1024, height: 1536 } as const;
const FOOTBALL_SPRITE = { width: 1086, height: 1448 } as const;

export const SWOLE_BEARIES = {
  classic: {
    name: "classic",
    label: "Classic Swole Beary",
    description: "The original powerhouse who punches, throws and flexes.",
    portrait: { src: "/beary-swole-closed.png", width: 1312, height: 1199 },
    stageFrames: {
      closed: { src: "/beary-swole-closed.png", width: 1312, height: 1199 },
      open: { src: "/beary-swole-open.png", width: 1305, height: 1205 },
    },
    visuals: {
      growth: 1.6,
      frameScale: 1.1319,
      mouthOffsetX: -0.2,
      mouthDistanceFromBottom: 172.8,
      sceneOffsetX: 0.2,
    },
    // The original flight path: two low corner sweeps, then two higher ones.
    motion: {
      roam: [
        { x: 0.12, y: 0.88, scaleOffset: -0.65, rotate: -7 },
        { x: 0.88, y: 0.7, scaleOffset: -0.35, rotate: 7 },
        { x: 0.12, y: 0.68, scaleOffset: -0.7, rotate: -9 },
        { x: 0.88, y: 0.52, scaleOffset: -0.55, rotate: 8 },
      ],
      settle: { dropPx: 16, scaleOffset: -0.16, rotate: -3 },
      release: { scaleOffset: -0.52, rotate: 10 },
      arrivalHopPx: [4, -3],
    },
    poses: {
      closed: {
        src: "/beary-swole-sprite-closed.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 769,
        visualScale: 1,
        registrationOffsetX: 0,
      },
      open: {
        src: "/beary-swole-sprite-open.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 778.8,
        visualScale: 1,
        registrationOffsetX: -10,
      },
      "power-up": {
        src: "/beary-swole-sprite-power-up.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 773.8,
        visualScale: 1.1,
        registrationOffsetX: -5,
      },
      gulp: {
        src: "/beary-swole-sprite-gulp.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 764.1,
        visualScale: 1.1,
        registrationOffsetX: 5,
      },
      windup: {
        src: "/beary-swole-sprite-windup.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 744,
        visualScale: 1.1,
        registrationOffsetX: 25,
      },
      punch: {
        src: "/beary-swole-sprite-punch.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 769.6,
        visualScale: 1.1,
        registrationOffsetX: -1,
      },
      throw: {
        src: "/beary-swole-sprite-throw.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 840.4,
        visualScale: 1.1,
        registrationOffsetX: -71,
      },
      victory: {
        src: "/beary-swole-sprite-victory.webp",
        ...CLASSIC_SPRITE,
        anchorCenterX: 793.4,
        visualScale: 1.1,
        registrationOffsetX: -24,
      },
    },
    timelines: {
      arrival: [
        { pose: "power-up", startPercent: 0, endPercent: 45 },
        { pose: "windup", startPercent: 45, endPercent: 88 },
        { pose: "closed", startPercent: 88, endPercent: 100 },
      ],
      action: [
        { pose: "power-up", startPercent: 0, endPercent: 33.1 },
        { pose: "open", startPercent: 33.1, endPercent: 35.5 },
        { pose: "gulp", startPercent: 35.5, endPercent: 45 },
        { pose: "windup", startPercent: 45, endPercent: 58 },
        { pose: "throw", startPercent: 58, endPercent: 81 },
        { pose: "closed", startPercent: 81, endPercent: 100 },
      ],
    },
  },
  cheer: {
    name: "cheer",
    label: "Cheer Swole Beary",
    description: "A tumbling pass: cartwheel out, land the catch, flip it away.",
    portrait: { src: "/beary-swole-cheer.webp", ...BASE_ART },
    stageFrames: {
      closed: { src: "/beary-swole-cheer.webp", ...BASE_ART },
      open: { src: "/beary-swole-cheer.webp", ...BASE_ART },
    },
    visuals: {
      growth: 1.6,
      frameScale: 0.9,
      // Measured on sprite 4, the frame that holds the star: at Swole the sidebar
      // never feeds, so these only ever place the full-screen catch.
      mouthOffsetX: 22.1,
      mouthDistanceFromBottom: 140.2,
      sceneOffsetX: 0.6,
    },
    // One tumbling pass across the board, left to right: she cartwheels in low
    // and keeps going the same way through the catch, the backflip carries her
    // up and over at 52%, and she comes down still travelling right. Every
    // waypoint has to move rightward, or the cartwheel reads as sliding back.
    motion: {
      roam: [
        { x: 0.14, y: 0.9, scaleOffset: -0.5, rotate: 18 },
        { x: 0.28, y: 0.84, scaleOffset: -0.4, rotate: 8 },
        { x: 0.74, y: 0.7, scaleOffset: -0.45, rotate: -10 },
        { x: 0.6, y: 0.78, scaleOffset: -0.32, rotate: 0 },
      ],
      midFlight: { x: 0.56, y: 0.52, scaleOffset: -0.55, rotate: -22 },
      settle: { dropPx: 16, scaleOffset: -0.12, rotate: -5 },
      release: { scaleOffset: -0.45, rotate: 14 },
      arrivalHopPx: [-50, -26],
    },
    // She tumbles, so every frame lines up on the middle of its artwork.
    poses: {
      closed: {
        src: "/beary-swole-cheer.webp",
        ...BASE_ART,
        anchorCenterX: 557,
        visualScale: 1,
        registrationOffsetX: 4,
      },
      open: {
        src: "/beary-swole-cheer-sprite-4.webp",
        ...CHEER_SPRITE,
        anchorCenterX: 577.5,
        visualScale: 1,
        registrationOffsetX: -17,
      },
      "power-up": {
        src: "/beary-swole-cheer-sprite-1.webp",
        ...CHEER_SPRITE,
        anchorCenterX: 560.5,
        visualScale: 1.08,
        registrationOffsetX: 1,
      },
      gulp: {
        src: "/beary-swole-cheer-sprite-5.webp",
        ...CHEER_SPRITE,
        anchorCenterX: 563.5,
        visualScale: 1.08,
        registrationOffsetX: -3,
      },
      windup: {
        src: "/beary-swole-cheer-sprite-3.webp",
        ...CHEER_SPRITE,
        anchorCenterX: 556.5,
        visualScale: 1.08,
        registrationOffsetX: 5,
      },
      punch: {
        src: "/beary-swole-cheer-sprite-2.webp",
        ...CHEER_SPRITE,
        anchorCenterX: 562.5,
        visualScale: 1.08,
        registrationOffsetX: -2,
      },
      throw: {
        src: "/beary-swole-cheer-sprite-7.webp",
        ...CHEER_SPRITE,
        anchorCenterX: 510.5,
        visualScale: 1.08,
        registrationOffsetX: 55,
      },
      victory: {
        src: "/beary-swole-cheer-sprite-6.webp",
        width: 1140,
        height: 1380,
        anchorCenterX: 559.5,
        visualScale: 1.08,
        registrationOffsetX: 11,
      },
    },
    timelines: {
      arrival: [
        { pose: "power-up", startPercent: 0, endPercent: 12 },
        { pose: "punch", startPercent: 12, endPercent: 24 },
        { pose: "windup", startPercent: 24, endPercent: 36 },
        { pose: "open", startPercent: 36, endPercent: 48 },
        { pose: "gulp", startPercent: 48, endPercent: 60 },
        { pose: "victory", startPercent: 60, endPercent: 74 },
        { pose: "throw", startPercent: 74, endPercent: 90 },
        { pose: "closed", startPercent: 90, endPercent: 100 },
      ],
      action: [
        { pose: "power-up", startPercent: 0, endPercent: 11 },
        { pose: "punch", startPercent: 11, endPercent: 22 },
        { pose: "windup", startPercent: 22, endPercent: 33.1 },
        { pose: "open", startPercent: 33.1, endPercent: 45 },
        { pose: "gulp", startPercent: 45, endPercent: 50 },
        { pose: "victory", startPercent: 50, endPercent: 58 },
        { pose: "throw", startPercent: 58, endPercent: 81 },
        { pose: "closed", startPercent: 81, endPercent: 100 },
      ],
    },
  },
  band: {
    name: "band",
    label: "Marching Band Swole Beary",
    description: "A drumline cadence marched right across the board.",
    portrait: { src: "/beary-swole-band.webp", ...BASE_ART },
    stageFrames: {
      closed: { src: "/beary-swole-band.webp", ...BASE_ART },
      open: { src: "/beary-swole-band.webp", ...BASE_ART },
    },
    visuals: {
      growth: 1.6,
      frameScale: 0.88,
      // Measured on sprite 4, the frame that holds the star.
      mouthOffsetX: 1.5,
      mouthDistanceFromBottom: 131.6,
      sceneOffsetX: -0.5,
    },
    // A marcher holds his line and covers ground: level, upright, always right.
    motion: {
      roam: [
        { x: 0.26, y: 0.88, scaleOffset: -0.45, rotate: 0 },
        { x: 0.42, y: 0.86, scaleOffset: -0.35, rotate: 0 },
        { x: 0.78, y: 0.74, scaleOffset: -0.4, rotate: 7 },
        { x: 0.58, y: 0.8, scaleOffset: -0.3, rotate: 0 },
      ],
      settle: { dropPx: 12, scaleOffset: -0.1, rotate: 0 },
      release: { scaleOffset: -0.42, rotate: 6 },
      arrivalHopPx: [10, -6],
    },
    // He stays upright, so every frame lines up on his head.
    poses: {
      closed: {
        src: "/beary-swole-band.webp",
        ...BASE_ART,
        anchorCenterX: 573.4,
        visualScale: 1,
        registrationOffsetX: 0,
      },
      open: {
        src: "/beary-swole-band-sprite-4.webp",
        ...BAND_SPRITE,
        anchorCenterX: 515.9,
        visualScale: 1,
        registrationOffsetX: 9,
      },
      "power-up": {
        src: "/beary-swole-band-sprite-1.webp",
        ...BAND_SPRITE,
        anchorCenterX: 485.3,
        visualScale: 1.08,
        registrationOffsetX: 41,
      },
      gulp: {
        src: "/beary-swole-band-sprite-5.webp",
        ...BAND_SPRITE,
        anchorCenterX: 438,
        visualScale: 1.08,
        registrationOffsetX: 92,
      },
      windup: {
        src: "/beary-swole-band-sprite-3.webp",
        ...BAND_SPRITE,
        anchorCenterX: 577.3,
        visualScale: 1.08,
        registrationOffsetX: -58,
      },
      punch: {
        src: "/beary-swole-band-sprite-2.webp",
        ...BAND_SPRITE,
        anchorCenterX: 532.1,
        visualScale: 1.08,
        registrationOffsetX: -9,
      },
      throw: {
        src: "/beary-swole-band-sprite-6.webp",
        ...BAND_SPRITE,
        anchorCenterX: 476.3,
        visualScale: 1.08,
        registrationOffsetX: 51,
      },
      victory: {
        src: "/beary-swole-band-sprite-6.webp",
        ...BAND_SPRITE,
        anchorCenterX: 476.3,
        visualScale: 1.08,
        registrationOffsetX: 51,
      },
    },
    timelines: {
      arrival: [
        { pose: "power-up", startPercent: 0, endPercent: 14 },
        { pose: "punch", startPercent: 14, endPercent: 28 },
        { pose: "windup", startPercent: 28, endPercent: 42 },
        { pose: "open", startPercent: 42, endPercent: 56 },
        { pose: "gulp", startPercent: 56, endPercent: 72 },
        { pose: "throw", startPercent: 72, endPercent: 90 },
        { pose: "closed", startPercent: 90, endPercent: 100 },
      ],
      action: [
        { pose: "power-up", startPercent: 0, endPercent: 12 },
        { pose: "punch", startPercent: 12, endPercent: 24 },
        { pose: "windup", startPercent: 24, endPercent: 33.1 },
        { pose: "open", startPercent: 33.1, endPercent: 45 },
        { pose: "gulp", startPercent: 45, endPercent: 58 },
        { pose: "throw", startPercent: 58, endPercent: 81 },
        { pose: "closed", startPercent: 81, endPercent: 100 },
      ],
    },
  },
  football: {
    name: "football",
    label: "Football Swole Beary",
    description: "A whole play: snap, carry, cut back, and launch it downfield.",
    portrait: { src: "/beary-swole-football.webp", ...BASE_ART },
    stageFrames: {
      closed: { src: "/beary-swole-football.webp", ...BASE_ART },
      open: { src: "/beary-swole-football.webp", ...BASE_ART },
    },
    visuals: {
      growth: 1.6,
      frameScale: 0.89,
      // Measured on sprite 2, the frame that holds the star.
      mouthOffsetX: 5.1,
      mouthDistanceFromBottom: 136.8,
      sceneOffsetX: -0.6,
    },
    // He sets low at the line, breaks left off the catch, then leaps up-left to
    // launch it, following the way sprites 4 and 5 are drawn moving.
    motion: {
      roam: [
        { x: 0.56, y: 0.95, scaleOffset: -0.45, rotate: 0 },
        { x: 0.38, y: 0.88, scaleOffset: -0.25, rotate: -6 },
        { x: 0.22, y: 0.62, scaleOffset: -0.4, rotate: -15 },
        { x: 0.52, y: 0.7, scaleOffset: -0.25, rotate: 0 },
      ],
      settle: { dropPx: 8, scaleOffset: -0.08, rotate: 4 },
      release: { scaleOffset: -0.4, rotate: 16 },
      arrivalHopPx: [-70, -38],
    },
    // He stays upright, so every frame lines up on his head.
    poses: {
      closed: {
        src: "/beary-swole-football.webp",
        ...BASE_ART,
        anchorCenterX: 577.2,
        visualScale: 1,
        registrationOffsetX: 0,
      },
      open: {
        src: "/beary-swole-football-sprite-2.webp",
        ...FOOTBALL_SPRITE,
        anchorCenterX: 568.4,
        visualScale: 1,
        registrationOffsetX: -9,
      },
      "power-up": {
        src: "/beary-swole-football-sprite-1.webp",
        ...FOOTBALL_SPRITE,
        anchorCenterX: 566.4,
        visualScale: 1.08,
        registrationOffsetX: -9,
      },
      gulp: {
        src: "/beary-swole-football-sprite-3.webp",
        ...FOOTBALL_SPRITE,
        anchorCenterX: 699.3,
        visualScale: 1.08,
        registrationOffsetX: -153,
      },
      windup: {
        src: "/beary-swole-football-sprite-4.webp",
        ...FOOTBALL_SPRITE,
        anchorCenterX: 497.1,
        visualScale: 1.08,
        registrationOffsetX: 66,
      },
      punch: {
        src: "/beary-swole-football-sprite-5.webp",
        ...FOOTBALL_SPRITE,
        anchorCenterX: 567.7,
        visualScale: 1.08,
        registrationOffsetX: -10,
      },
      throw: {
        src: "/beary-swole-football-sprite-5.webp",
        ...FOOTBALL_SPRITE,
        anchorCenterX: 567.7,
        visualScale: 1.08,
        registrationOffsetX: -10,
      },
      victory: {
        src: "/beary-swole-football-sprite-6.webp",
        ...FOOTBALL_SPRITE,
        anchorCenterX: 551.2,
        visualScale: 1.08,
        registrationOffsetX: 7,
      },
    },
    timelines: {
      arrival: [
        { pose: "power-up", startPercent: 0, endPercent: 14 },
        { pose: "open", startPercent: 14, endPercent: 30 },
        { pose: "gulp", startPercent: 30, endPercent: 46 },
        { pose: "windup", startPercent: 46, endPercent: 60 },
        { pose: "throw", startPercent: 60, endPercent: 76 },
        { pose: "victory", startPercent: 76, endPercent: 90 },
        { pose: "closed", startPercent: 90, endPercent: 100 },
      ],
      action: [
        { pose: "power-up", startPercent: 0, endPercent: 12 },
        { pose: "open", startPercent: 12, endPercent: 45 },
        { pose: "gulp", startPercent: 45, endPercent: 52 },
        { pose: "windup", startPercent: 52, endPercent: 58 },
        { pose: "throw", startPercent: 58, endPercent: 81 },
        { pose: "victory", startPercent: 81, endPercent: 92 },
        { pose: "closed", startPercent: 92, endPercent: 100 },
      ],
    },
  },
} as const satisfies Record<SwoleBearyName, SwoleBearyDefinition>;

/**
 * `.group-star-bearcat__art` and `.swole-screen-scene__figure` in globals.css.
 * Every frame is `object-fit: contain` inside this box, so a source pixel is
 * worth `containScale` box pixels — the square classic sprites are limited by
 * the box width, the taller costume canvases by its height.
 */
const POSE_ART_BOX = { width: 190, height: 190 * 1310 / 1200 };

/** The unscaled height of the full-screen figure, for keeping it on screen. */
export const POSE_FIGURE_HEIGHT = POSE_ART_BOX.height;

function poseContainScale(asset: SwolePoseAsset) {
  return Math.min(POSE_ART_BOX.width / asset.width, POSE_ART_BOX.height / asset.height);
}

/**
 * The registration nudge as a percentage of the frame's own box, which is what
 * the CSS `translate` resolves against.
 */
export function poseRegistrationPercent(asset: SwolePoseAsset) {
  return asset.registrationOffsetX * poseContainScale(asset) / POSE_ART_BOX.width * 100;
}

/**
 * Where this pose's anchor lands relative to the Beary's centre line, in source
 * pixels, after its emphasis scale and registration nudge. Poses in one
 * timeline should agree, or the figure jerks sideways between frames.
 */
export function poseAnchorOffsetX(asset: SwolePoseAsset) {
  return (asset.anchorCenterX - asset.width / 2) * asset.visualScale
    + asset.registrationOffsetX;
}

export function swoleBeary(name: SwoleBearyName): SwoleBearyDefinition {
  return SWOLE_BEARIES[name];
}

export function swolePoseAssets(name: SwoleBearyName) {
  return SWOLE_BEARIES[name].poses;
}

export function swolePoseTimelines(name: SwoleBearyName) {
  return SWOLE_BEARIES[name].timelines;
}

export function swoleBearyVisuals(name: SwoleBearyName): SwoleBearyVisuals {
  return SWOLE_BEARIES[name].visuals;
}

export function swoleBearyMotion(name: SwoleBearyName): SwoleBearyMotion {
  return SWOLE_BEARIES[name].motion;
}

/**
 * Every distinct image the chosen Beary can show. Only the selected Beary is
 * preloaded, so switching costumes never makes the board fetch all four sets.
 */
export function swoleSpriteSources(name: SwoleBearyName): string[] {
  const beary = SWOLE_BEARIES[name];
  return [...new Set([
    ...Object.values(beary.poses).map(({ src }) => src),
    beary.stageFrames.closed.src,
    beary.stageFrames.open.src,
  ])];
}
