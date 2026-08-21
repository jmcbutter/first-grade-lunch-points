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
};

export type SwolePoseWindow = {
  pose: SwolePoseName;
  startPercent: number;
  endPercent: number;
};

export const SWOLE_POSE_ASSETS = {
  closed: {
    src: "/beary-swole-sprite-closed.webp",
    width: 1536,
    height: 1536,
    visualScale: 1,
  },
  open: {
    src: "/beary-swole-sprite-open.webp",
    width: 1536,
    height: 1536,
    visualScale: 1,
  },
  "power-up": {
    src: "/beary-swole-sprite-power-up.webp",
    width: 1536,
    height: 1536,
    visualScale: 1.1,
  },
  gulp: {
    src: "/beary-swole-sprite-gulp.webp",
    width: 1536,
    height: 1536,
    visualScale: 1.1,
  },
  windup: {
    src: "/beary-swole-sprite-windup.webp",
    width: 1536,
    height: 1536,
    visualScale: 1.1,
  },
  punch: {
    src: "/beary-swole-sprite-punch.webp",
    width: 1536,
    height: 1536,
    visualScale: 1.1,
  },
  throw: {
    src: "/beary-swole-sprite-throw.webp",
    width: 1536,
    height: 1536,
    visualScale: 1.1,
  },
  victory: {
    src: "/beary-swole-sprite-victory.webp",
    width: 1536,
    height: 1536,
    visualScale: 1.1,
  },
} as const satisfies Record<SwolePoseName, SwolePoseAsset>;

export const SWOLE_POSE_SCENE_MS: Record<SwoleScreenMode, number> = {
  arrival: 3100,
  action: 3800,
};

export const SWOLE_POSE_TIMELINES = {
  arrival: [
    { pose: "power-up", startPercent: 0, endPercent: 38 },
    { pose: "victory", startPercent: 38, endPercent: 82 },
    { pose: "closed", startPercent: 82, endPercent: 100 },
  ],
  action: [
    { pose: "power-up", startPercent: 0, endPercent: 33.1 },
    // The neutral open-mouth frame owns the exact 1,258 ms star-catch instant.
    { pose: "open", startPercent: 33.1, endPercent: 35.5 },
    { pose: "gulp", startPercent: 35.5, endPercent: 45 },
    { pose: "windup", startPercent: 45, endPercent: 58 },
    { pose: "punch", startPercent: 58, endPercent: 68 },
    { pose: "throw", startPercent: 68, endPercent: 81 },
    { pose: "victory", startPercent: 81, endPercent: 94 },
    { pose: "closed", startPercent: 94, endPercent: 100 },
  ],
} as const satisfies Record<SwoleScreenMode, readonly SwolePoseWindow[]>;
