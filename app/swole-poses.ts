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
   * Measured centre of the head on this canvas, in source pixels. Read it with
   * `node scripts/measure-swole-art.mjs <file>`.
   */
  headCenterX: number;
  /**
   * Source pixels of horizontal nudge that put this pose's head back on the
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
// catch at 33.1%, the swallow at 45% and the throw at 58%.
export const SWOLE_POSE_SCENE_MS: Record<SwoleScreenMode, number> = {
  arrival: 3100,
  action: 3800,
};

const CLASSIC_SPRITE = { width: 1536, height: 1536 } as const;
const VARIANT_SPRITE = { width: 1122, height: 1402 } as const;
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
    poses: {
      closed: {
        src: "/beary-swole-sprite-closed.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 769,
        visualScale: 1,
        registrationOffsetX: 0,
      },
      open: {
        src: "/beary-swole-sprite-open.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 778.8,
        visualScale: 1,
        registrationOffsetX: -10,
      },
      "power-up": {
        src: "/beary-swole-sprite-power-up.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 773.8,
        visualScale: 1.1,
        registrationOffsetX: -5,
      },
      gulp: {
        src: "/beary-swole-sprite-gulp.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 764.1,
        visualScale: 1.1,
        registrationOffsetX: 5,
      },
      windup: {
        src: "/beary-swole-sprite-windup.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 744,
        visualScale: 1.1,
        registrationOffsetX: 25,
      },
      punch: {
        src: "/beary-swole-sprite-punch.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 769.6,
        visualScale: 1.1,
        registrationOffsetX: -1,
      },
      throw: {
        src: "/beary-swole-sprite-throw.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 840.4,
        visualScale: 1.1,
        registrationOffsetX: -71,
      },
      victory: {
        src: "/beary-swole-sprite-victory.webp",
        ...CLASSIC_SPRITE,
        headCenterX: 793.4,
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
    description: "Megaphone up, fists high, and a jump for every star.",
    portrait: { src: "/beary-swole-cheer.webp", width: 1122, height: 1402 },
    // Sprites 5 and 3 share a head position, so the chomp does not slide sideways.
    stageFrames: {
      closed: { src: "/beary-swole-cheer-sprite-5.webp", ...VARIANT_SPRITE },
      open: { src: "/beary-swole-cheer-sprite-3.webp", ...VARIANT_SPRITE },
    },
    visuals: {
      growth: 1.6,
      frameScale: 0.92,
      mouthOffsetX: -1.8,
      mouthDistanceFromBottom: 150.9,
      sceneOffsetX: 2.8,
    },
    // Registration keeps every head on sprite 5's centre line after its scale;
    // sprite 5 is also the resting frame the mouth anchor above was measured on.
    poses: {
      closed: {
        src: "/beary-swole-cheer-sprite-1.webp",
        ...VARIANT_SPRITE,
        headCenterX: 551.6,
        visualScale: 1,
        registrationOffsetX: 7,
      },
      open: {
        src: "/beary-swole-cheer-sprite-3.webp",
        ...VARIANT_SPRITE,
        headCenterX: 565,
        visualScale: 1,
        registrationOffsetX: -6,
      },
      "power-up": {
        src: "/beary-swole-cheer-sprite-2.webp",
        ...VARIANT_SPRITE,
        headCenterX: 580.5,
        visualScale: 1.08,
        registrationOffsetX: -23,
      },
      gulp: {
        src: "/beary-swole-cheer-sprite-5.webp",
        ...VARIANT_SPRITE,
        headCenterX: 558.7,
        visualScale: 1.08,
        registrationOffsetX: 0,
      },
      windup: {
        src: "/beary-swole-cheer-sprite-2.webp",
        ...VARIANT_SPRITE,
        headCenterX: 580.5,
        visualScale: 1.08,
        registrationOffsetX: -23,
      },
      punch: {
        src: "/beary-swole-cheer-sprite-4.webp",
        ...VARIANT_SPRITE,
        headCenterX: 598,
        visualScale: 1.08,
        registrationOffsetX: -42,
      },
      throw: {
        src: "/beary-swole-cheer-sprite-4.webp",
        ...VARIANT_SPRITE,
        headCenterX: 598,
        visualScale: 1.08,
        registrationOffsetX: -42,
      },
      victory: {
        src: "/beary-swole-cheer-sprite-3.webp",
        ...VARIANT_SPRITE,
        headCenterX: 565,
        visualScale: 1.08,
        registrationOffsetX: -7,
      },
    },
    timelines: {
      arrival: [
        { pose: "closed", startPercent: 0, endPercent: 12 },
        { pose: "power-up", startPercent: 12, endPercent: 45 },
        { pose: "punch", startPercent: 45, endPercent: 72 },
        { pose: "victory", startPercent: 72, endPercent: 88 },
        { pose: "closed", startPercent: 88, endPercent: 100 },
      ],
      action: [
        { pose: "power-up", startPercent: 0, endPercent: 20 },
        { pose: "punch", startPercent: 20, endPercent: 33.1 },
        { pose: "open", startPercent: 33.1, endPercent: 35.5 },
        { pose: "gulp", startPercent: 35.5, endPercent: 45 },
        { pose: "windup", startPercent: 45, endPercent: 58 },
        { pose: "throw", startPercent: 58, endPercent: 81 },
        { pose: "victory", startPercent: 81, endPercent: 92 },
        { pose: "closed", startPercent: 92, endPercent: 100 },
      ],
    },
  },
  band: {
    name: "band",
    label: "Marching Band Swole Beary",
    description: "Drumline shako and snare. Still waiting on his pose sprites.",
    portrait: { src: "/beary-swole-band.webp", width: 1122, height: 1402 },
    stageFrames: {
      closed: { src: "/beary-swole-band.webp", ...VARIANT_SPRITE },
      open: { src: "/beary-swole-band.webp", ...VARIANT_SPRITE },
    },
    visuals: {
      growth: 1.6,
      frameScale: 0.88,
      mouthOffsetX: 2.5,
      mouthDistanceFromBottom: 136.8,
      sceneOffsetX: -0.5,
    },
    poses: singleArtPoses("/beary-swole-band.webp", 12.4),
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
  football: {
    name: "football",
    label: "Football Swole Beary",
    description: "Snap, carry, and launch the star downfield like a game ball.",
    portrait: { src: "/beary-swole-football.webp", width: 1122, height: 1402 },
    // The helmet facemask hides his mouth in every sprite, so there is no jaw to
    // flip: the sidebar rests on his flex, and the "open" frame is the one where
    // he secures the ball.
    stageFrames: {
      closed: { src: "/beary-swole-football-sprite-6.webp", ...FOOTBALL_SPRITE },
      open: { src: "/beary-swole-football-sprite-2.webp", ...FOOTBALL_SPRITE },
    },
    visuals: {
      growth: 1.6,
      frameScale: 0.89,
      mouthOffsetX: 0.1,
      mouthDistanceFromBottom: 153,
      sceneOffsetX: 0.1,
    },
    // Registration keeps every head on sprite 6's centre line after its scale,
    // which matters most for the two running frames that lean far off-canvas.
    poses: {
      closed: {
        src: "/beary-swole-football-sprite-6.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 551.2,
        visualScale: 1,
        registrationOffsetX: 0,
      },
      open: {
        src: "/beary-swole-football-sprite-2.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 568.4,
        visualScale: 1,
        registrationOffsetX: -17,
      },
      "power-up": {
        src: "/beary-swole-football-sprite-1.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 566.4,
        visualScale: 1.08,
        registrationOffsetX: -17,
      },
      gulp: {
        src: "/beary-swole-football-sprite-3.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 699.3,
        visualScale: 1.08,
        registrationOffsetX: -161,
      },
      windup: {
        src: "/beary-swole-football-sprite-4.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 497.1,
        visualScale: 1.08,
        registrationOffsetX: 58,
      },
      punch: {
        src: "/beary-swole-football-sprite-5.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 567.7,
        visualScale: 1.08,
        registrationOffsetX: -18,
      },
      throw: {
        src: "/beary-swole-football-sprite-5.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 567.7,
        visualScale: 1.08,
        registrationOffsetX: -18,
      },
      victory: {
        src: "/beary-swole-football-sprite-6.webp",
        ...FOOTBALL_SPRITE,
        headCenterX: 551.2,
        visualScale: 1.08,
        registrationOffsetX: -1,
      },
    },
    // He sets in a three-point stance, leaps, then stands up flexing.
    timelines: {
      arrival: [
        { pose: "power-up", startPercent: 0, endPercent: 45 },
        { pose: "punch", startPercent: 45, endPercent: 82 },
        { pose: "victory", startPercent: 82, endPercent: 100 },
      ],
      // Snap, break away, secure the star, carry it, then launch it downfield.
      action: [
        { pose: "power-up", startPercent: 0, endPercent: 20 },
        { pose: "punch", startPercent: 20, endPercent: 33.1 },
        { pose: "open", startPercent: 33.1, endPercent: 37 },
        { pose: "gulp", startPercent: 37, endPercent: 45 },
        { pose: "windup", startPercent: 45, endPercent: 58 },
        { pose: "throw", startPercent: 58, endPercent: 81 },
        { pose: "closed", startPercent: 81, endPercent: 100 },
      ],
    },
  },
} as const satisfies Record<SwoleBearyName, SwoleBearyDefinition>;

/**
 * A Beary drawn as one still keeps the full pose vocabulary so the scene, the
 * timelines and the tests behave exactly as they will once its sprites land.
 * `headOffsetX` is the head's distance from the canvas centre, which is all the
 * registration needed to cancel the emphasis scale on the action poses.
 */
function singleArtPoses(src: string, headOffsetX: number) {
  return Object.fromEntries(
    SWOLE_POSE_NAMES.map((pose) => {
      const visualScale = pose === "closed" || pose === "open" ? 1 : 1.08;
      return [pose, {
        src,
        ...VARIANT_SPRITE,
        headCenterX: VARIANT_SPRITE.width / 2 + headOffsetX,
        visualScale,
        registrationOffsetX: Math.round(headOffsetX - headOffsetX * visualScale),
      }];
    }),
  ) as Record<SwolePoseName, SwolePoseAsset>;
}

/**
 * `.group-star-bearcat__art` and `.swole-screen-scene__figure` in globals.css.
 * Every frame is `object-fit: contain` inside this box, so a source pixel is
 * worth `containScale` box pixels — the square classic sprites are limited by
 * the box width, the taller costume canvases by its height.
 */
const POSE_ART_BOX = { width: 190, height: 190 * 1310 / 1200 };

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
 * Where this pose's head lands relative to the Beary's centre line, in source
 * pixels, after its emphasis scale and registration nudge. Poses in one
 * timeline should agree, or the figure jerks sideways between frames.
 */
export function poseHeadOffsetX(asset: SwolePoseAsset) {
  return (asset.headCenterX - asset.width / 2) * asset.visualScale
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
