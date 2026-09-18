/**
 * Teachers pick the season the board wears. A theme only dresses the stage
 * behind the scoreboard — the background wash and the decorations drawn on it.
 * Classroom cards, Beary, buttons and every piece of text keep the school
 * palette and its checked contrast, so a theme can never make the board harder
 * to read from the back of the cafeteria.
 */

export type SeasonName = "everyday" | "fall";

export type SeasonalThemeName =
  | "everyday"
  | "fall-leaves"
  | "fall-pumpkins"
  | "fall-foliage";

export type SeasonalDecorShape =
  | "maple-leaf"
  | "oak-leaf"
  | "acorn"
  | "pumpkin"
  | "squash"
  | "wheat"
  | "canopy";

/** 1–4, the theme's decoration colors from lightest to deepest. */
export type SeasonalTint = 1 | 2 | 3 | 4;

export type SeasonalDecorPiece = {
  shape: SeasonalDecorShape;
  /** Distance from the left edge, in percent of the board's width. */
  x: number;
  /** Distance from the anchored edge, in percent of the board's height. */
  y: number;
  /** Which edge `y` measures from. Pumpkins and squashes sit on the floor. */
  anchor: "top" | "bottom";
  /** Width in vmin, so one layout reads on a phone and on a projector. */
  size: number;
  rotate: number;
  tint: SeasonalTint;
};

export type SeasonalDriftLeaf = {
  shape: "maple-leaf" | "oak-leaf";
  /** Starting column, in percent of the board's width. */
  x: number;
  size: number;
  /** Seconds for one fall from above the board to below it. */
  duration: number;
  /** Seconds before this leaf's first fall, so they never march in step. */
  delay: number;
  /** How far the leaf swings either side of its lane, in vmin. */
  sway: number;
  /** Degrees the leaf turns over during one fall. */
  spin: number;
  tint: SeasonalTint;
};

export type SeasonalTheme = {
  name: SeasonalThemeName;
  season: SeasonName;
  label: string;
  description: string;
  /**
   * Still decorations. These are the whole theme when celebrations are off or
   * the display asks for reduced motion, so every theme needs enough of them
   * to read as its season without a single thing moving.
   */
  scatter: readonly SeasonalDecorPiece[];
  /** Leaves that drift down the board while celebrations are on. */
  drift: readonly SeasonalDriftLeaf[];
};

/**
 * Evenly spaced falling leaves with no two alike. Lanes are spread across the
 * board and then nudged by a repeating three-step offset, which keeps leaves
 * from lining up in a column or falling in lockstep without needing a random
 * seed that would differ between the server and the browser.
 */
function driftLeaves(
  count: number,
  { slowest, fastest }: { slowest: number; fastest: number },
): SeasonalDriftLeaf[] {
  return Array.from({ length: count }, (_, index) => {
    const lane = (index + 0.5) / count;
    const step = index % 3;
    const pace = (index % 5) / 4;
    return {
      shape: index % 2 === 0 ? "maple-leaf" : "oak-leaf",
      x: Math.round(Math.min(98, Math.max(2, lane * 100 + (step - 1) * 4)) * 10) / 10,
      size: 3.2 + (index % 4) * 0.9,
      duration: fastest + (slowest - fastest) * pace,
      delay: Math.round(((index * 1.7) % slowest) * 10) / 10,
      sway: 4 + step * 3,
      spin: index % 2 === 0 ? 300 + step * 60 : -(260 + step * 60),
      tint: ((index % 4) + 1) as SeasonalTint,
    };
  });
}

/*
 * The scoreboard fills the middle of the board, so still decorations live in
 * the margins it leaves: the two side columns, the header band above it and
 * the strip below it. On a projector those margins are wide and every piece
 * is fully in view; on a phone the same pieces peek out from the edges.
 */
const FALL_LEAVES_SCATTER: readonly SeasonalDecorPiece[] = [
  { shape: "maple-leaf", x: 2.5, y: 18, anchor: "top", size: 9, rotate: -18, tint: 2 },
  { shape: "oak-leaf", x: 1.5, y: 44, anchor: "top", size: 7, rotate: 26, tint: 1 },
  { shape: "acorn", x: 3, y: 26, anchor: "bottom", size: 5, rotate: -8, tint: 4 },
  { shape: "maple-leaf", x: 2, y: 6, anchor: "bottom", size: 8.5, rotate: 14, tint: 3 },
  { shape: "oak-leaf", x: 97.5, y: 20, anchor: "top", size: 8, rotate: 24, tint: 1 },
  { shape: "maple-leaf", x: 98.5, y: 48, anchor: "top", size: 7.5, rotate: -32, tint: 3 },
  { shape: "acorn", x: 97, y: 30, anchor: "bottom", size: 4.5, rotate: 16, tint: 4 },
  { shape: "maple-leaf", x: 98, y: 5, anchor: "bottom", size: 9, rotate: -22, tint: 2 },
  { shape: "oak-leaf", x: 38, y: 1, anchor: "top", size: 6, rotate: 34, tint: 2 },
  { shape: "maple-leaf", x: 56, y: 0.5, anchor: "top", size: 6.5, rotate: -26, tint: 1 },
];

const FALL_PUMPKINS_SCATTER: readonly SeasonalDecorPiece[] = [
  { shape: "pumpkin", x: 4, y: 1, anchor: "bottom", size: 15, rotate: -4, tint: 1 },
  { shape: "squash", x: 2, y: 13, anchor: "bottom", size: 9, rotate: 10, tint: 2 },
  { shape: "wheat", x: 2.5, y: 34, anchor: "bottom", size: 12, rotate: -7, tint: 3 },
  { shape: "maple-leaf", x: 3, y: 22, anchor: "top", size: 7, rotate: -26, tint: 2 },
  { shape: "pumpkin", x: 96, y: 0.5, anchor: "bottom", size: 14, rotate: 5, tint: 2 },
  { shape: "squash", x: 98, y: 14, anchor: "bottom", size: 8.5, rotate: -11, tint: 4 },
  { shape: "wheat", x: 97.5, y: 36, anchor: "bottom", size: 11, rotate: 7, tint: 3 },
  { shape: "oak-leaf", x: 97, y: 24, anchor: "top", size: 6.5, rotate: 30, tint: 3 },
  { shape: "pumpkin", x: 42, y: 0, anchor: "top", size: 8, rotate: -6, tint: 1 },
  { shape: "acorn", x: 58, y: 1, anchor: "top", size: 4.5, rotate: 12, tint: 4 },
];

const FALL_FOLIAGE_SCATTER: readonly SeasonalDecorPiece[] = [
  { shape: "canopy", x: 1, y: -16, anchor: "top", size: 48, rotate: 0, tint: 3 },
  { shape: "canopy", x: 99, y: -20, anchor: "top", size: 54, rotate: 0, tint: 2 },
  { shape: "canopy", x: 50, y: -32, anchor: "top", size: 44, rotate: 0, tint: 1 },
  { shape: "canopy", x: 2, y: -18, anchor: "bottom", size: 36, rotate: 0, tint: 4 },
  { shape: "canopy", x: 98, y: -22, anchor: "bottom", size: 40, rotate: 0, tint: 3 },
  { shape: "maple-leaf", x: 2.5, y: 40, anchor: "top", size: 7.5, rotate: 28, tint: 3 },
  { shape: "oak-leaf", x: 97.5, y: 44, anchor: "top", size: 6.5, rotate: -20, tint: 4 },
  { shape: "acorn", x: 3, y: 12, anchor: "bottom", size: 5, rotate: 14, tint: 4 },
  { shape: "maple-leaf", x: 97, y: 10, anchor: "bottom", size: 8, rotate: -30, tint: 2 },
];

export const SEASONAL_THEMES: Readonly<Record<SeasonalThemeName, SeasonalTheme>> = {
  everyday: {
    name: "everyday",
    season: "everyday",
    label: "Everyday",
    description: "The school's own red, gold and silver board.",
    scatter: [],
    drift: [],
  },
  "fall-leaves": {
    name: "fall-leaves",
    season: "fall",
    label: "Falling leaves",
    description: "A warm amber sky with maple and oak leaves drifting down the board.",
    scatter: FALL_LEAVES_SCATTER,
    drift: driftLeaves(14, { slowest: 26, fastest: 14 }),
  },
  "fall-pumpkins": {
    name: "fall-pumpkins",
    season: "fall",
    label: "Pumpkin patch",
    description: "Pumpkins, squashes and wheat resting along a harvest field.",
    scatter: FALL_PUMPKINS_SCATTER,
    drift: driftLeaves(5, { slowest: 36, fastest: 26 }),
  },
  "fall-foliage": {
    name: "fall-foliage",
    season: "fall",
    label: "Fall foliage",
    description: "Gold and maple-red treetops framing the scoreboard.",
    scatter: FALL_FOLIAGE_SCATTER,
    drift: driftLeaves(8, { slowest: 32, fastest: 22 }),
  },
};

export const SEASONAL_THEME_ORDER = [
  "everyday",
  "fall-leaves",
  "fall-pumpkins",
  "fall-foliage",
] as const satisfies readonly SeasonalThemeName[];

export const DEFAULT_SEASONAL_THEME: SeasonalThemeName = "everyday";

/** Seasons in the order the teacher corner lists them. */
export const SEASON_ORDER = [
  { id: "everyday", label: "All year" },
  { id: "fall", label: "Fall" },
] as const satisfies readonly { id: SeasonName; label: string }[];

export function isSeasonalTheme(value: unknown): value is SeasonalThemeName {
  return typeof value === "string"
    && (SEASONAL_THEME_ORDER as readonly string[]).includes(value);
}

export function normalizeSeasonalTheme(value: unknown): SeasonalThemeName {
  return isSeasonalTheme(value) ? value : DEFAULT_SEASONAL_THEME;
}

export function seasonalTheme(value: unknown): SeasonalTheme {
  return SEASONAL_THEMES[normalizeSeasonalTheme(value)];
}

export function seasonalThemesFor(season: SeasonName): SeasonalTheme[] {
  return SEASONAL_THEME_ORDER
    .map((name) => SEASONAL_THEMES[name])
    .filter((theme) => theme.season === season);
}
