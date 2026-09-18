import { SWOLE_BEARY_ORDER, type SwoleBearyName } from "./swole-poses";

/**
 * Teachers pick the season the board wears. A theme dresses the stage behind
 * the scoreboard — its wash, its scenery and how that scenery moves — and it
 * brings the Swole Bearies that belong to its season with it. Classroom cards,
 * stars, buttons and every piece of text keep the school palette and its
 * checked contrast, so a theme can never make the board harder to read from
 * the back of the cafeteria.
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
  | "leaf-pile"
  | "branch"
  | "pumpkin"
  | "squash"
  | "wheat"
  | "corn-stalk"
  | "hay-bale"
  | "scarecrow"
  | "tree"
  | "canopy";

/** 1–4, the theme's decoration colors from lightest to deepest. */
export type SeasonalTint = 1 | 2 | 3 | 4;

export type SeasonalDecorPiece = {
  shape: SeasonalDecorShape;
  /** Distance from the left edge, in percent of the board's width. */
  x: number;
  /** Distance from the anchored edge, in percent of the board's height. */
  y: number;
  /** Which edge `y` measures from. Scenery mostly stands on the floor. */
  anchor: "top" | "bottom";
  /** Width in vmin, so one layout reads on a phone and on a projector. */
  size: number;
  rotate: number;
  tint: SeasonalTint;
};

/** How the loose leaves of a theme travel across the board. */
export type SeasonalDriftMotion = "fall" | "tumble";

export type SeasonalDriftLeaf = {
  shape: "maple-leaf" | "oak-leaf";
  /**
   * Where the leaf crosses the edge it enters from, in percent: across the
   * top for a falling theme, up from the floor for a tumbling one.
   */
  lane: number;
  size: number;
  /** Seconds for one trip across the board. */
  duration: number;
  /** Seconds before this leaf's first trip, so they never march in step. */
  delay: number;
  /** How far the leaf swings either side of its lane, in vmin. */
  sway: number;
  /** Degrees the leaf turns over during one trip. */
  spin: number;
  tint: SeasonalTint;
};

export type SeasonalTheme = {
  name: SeasonalThemeName;
  season: SeasonName;
  label: string;
  description: string;
  /**
   * The Swole Beary this theme falls back to when the saved costume belongs
   * to another season. Each fall theme leads with a different one, so the
   * board changes character and not just color.
   */
  featuredSwoleBeary: SwoleBearyName;
  /**
   * Still scenery. This is the whole theme when celebrations are off or the
   * display asks for reduced motion, so every theme needs enough of it to
   * read as its season without a single thing moving.
   */
  scatter: readonly SeasonalDecorPiece[];
  driftMotion: SeasonalDriftMotion;
  /** Loose leaves crossing the board while celebrations are on. */
  drift: readonly SeasonalDriftLeaf[];
};

export type Season = {
  id: SeasonName;
  label: string;
  /** The Swole Beary costumes the teacher corner offers under this season. */
  swoleBearies: readonly SwoleBearyName[];
};

/**
 * Evenly spaced loose leaves with no two alike. Lanes are spread across the
 * entry edge and then nudged by a repeating three-step offset, which keeps
 * leaves from lining up or travelling in lockstep without needing a random
 * seed that would differ between the server and the browser.
 */
function driftLeaves(
  count: number,
  {
    slowest,
    fastest,
    laneFrom = 2,
    laneTo = 98,
  }: { slowest: number; fastest: number; laneFrom?: number; laneTo?: number },
): SeasonalDriftLeaf[] {
  const span = laneTo - laneFrom;
  return Array.from({ length: count }, (_, index) => {
    const lane = (index + 0.5) / count;
    const step = index % 3;
    const pace = (index % 5) / 4;
    const nudge = ((step - 1) * span) / (count * 1.5);
    return {
      shape: index % 2 === 0 ? "maple-leaf" : "oak-leaf",
      lane: Math.round(
        Math.min(laneTo, Math.max(laneFrom, laneFrom + lane * span + nudge)) * 10,
      ) / 10,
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
 * The scoreboard fills the middle of the board, so scenery lives in the two
 * margins it leaves. A projector at 1920×1080 gives the stage 1460px and
 * leaves a column about 12% of the width down each side, plus the gap in the
 * header between the title and the buttons: every piece below is placed and
 * sized to stand inside one of those. A narrower screen crops the same
 * scenery at the edges rather than sliding it over the scores.
 */

/** A blustery afternoon: a bare branch overhead and leaves piling up below. */
const FALL_LEAVES_SCATTER: readonly SeasonalDecorPiece[] = [
  { shape: "branch", x: 4.5, y: -3, anchor: "top", size: 24, rotate: 0, tint: 4 },
  { shape: "leaf-pile", x: 5, y: 0, anchor: "bottom", size: 21, rotate: 0, tint: 2 },
  { shape: "leaf-pile", x: 95, y: 0, anchor: "bottom", size: 19, rotate: 0, tint: 1 },
  { shape: "maple-leaf", x: 5.5, y: 34, anchor: "top", size: 8, rotate: -18, tint: 2 },
  { shape: "acorn", x: 4, y: 26, anchor: "bottom", size: 5, rotate: -8, tint: 4 },
  { shape: "oak-leaf", x: 95.5, y: 22, anchor: "top", size: 8, rotate: 24, tint: 1 },
  { shape: "maple-leaf", x: 94, y: 44, anchor: "top", size: 8.5, rotate: -32, tint: 3 },
  { shape: "acorn", x: 96, y: 30, anchor: "bottom", size: 5, rotate: 16, tint: 4 },
  { shape: "maple-leaf", x: 44, y: -1, anchor: "top", size: 7, rotate: -26, tint: 3 },
  { shape: "oak-leaf", x: 52, y: 0.5, anchor: "top", size: 6, rotate: 18, tint: 2 },
];

/** A sunny harvest field: corn at the fences, a scarecrow keeping watch. */
const FALL_PUMPKINS_SCATTER: readonly SeasonalDecorPiece[] = [
  { shape: "corn-stalk", x: 3.5, y: 0, anchor: "bottom", size: 17, rotate: -3, tint: 3 },
  { shape: "corn-stalk", x: 8, y: 0, anchor: "bottom", size: 14, rotate: 4, tint: 3 },
  { shape: "hay-bale", x: 5, y: 19, anchor: "bottom", size: 14, rotate: 0, tint: 1 },
  { shape: "pumpkin", x: 9, y: 20, anchor: "bottom", size: 9, rotate: -5, tint: 1 },
  { shape: "wheat", x: 4, y: 36, anchor: "bottom", size: 12, rotate: -7, tint: 3 },
  { shape: "scarecrow", x: 95, y: 0, anchor: "bottom", size: 21, rotate: 0, tint: 4 },
  { shape: "corn-stalk", x: 92.5, y: 0, anchor: "bottom", size: 13, rotate: 3, tint: 3 },
  { shape: "pumpkin", x: 95.5, y: 21, anchor: "bottom", size: 10, rotate: 4, tint: 2 },
  { shape: "squash", x: 91.5, y: 22, anchor: "bottom", size: 8, rotate: -11, tint: 4 },
  { shape: "wheat", x: 96, y: 38, anchor: "bottom", size: 11, rotate: 7, tint: 3 },
  { shape: "pumpkin", x: 44, y: 0, anchor: "top", size: 7.5, rotate: -6, tint: 1 },
  { shape: "maple-leaf", x: 53, y: 1, anchor: "top", size: 6, rotate: 12, tint: 2 },
];

/** Deep in the woods: a treeline down both sides under a lit-up canopy. */
const FALL_FOLIAGE_SCATTER: readonly SeasonalDecorPiece[] = [
  { shape: "canopy", x: 9, y: -24, anchor: "top", size: 40, rotate: 0, tint: 3 },
  { shape: "canopy", x: 91, y: -27, anchor: "top", size: 44, rotate: 0, tint: 2 },
  { shape: "tree", x: 3.5, y: 0, anchor: "bottom", size: 25, rotate: 0, tint: 3 },
  { shape: "tree", x: 7.5, y: 2, anchor: "bottom", size: 15, rotate: 0, tint: 1 },
  { shape: "tree", x: 9, y: 0, anchor: "bottom", size: 10, rotate: 0, tint: 2 },
  { shape: "tree", x: 96, y: 0, anchor: "bottom", size: 26, rotate: 0, tint: 2 },
  { shape: "tree", x: 92.5, y: 2, anchor: "bottom", size: 16, rotate: 0, tint: 3 },
  { shape: "tree", x: 91, y: 0, anchor: "bottom", size: 10, rotate: 0, tint: 1 },
  { shape: "acorn", x: 6, y: 3, anchor: "bottom", size: 5, rotate: 14, tint: 4 },
  { shape: "maple-leaf", x: 94, y: 4, anchor: "bottom", size: 7, rotate: -30, tint: 1 },
  { shape: "oak-leaf", x: 3, y: 42, anchor: "top", size: 6.5, rotate: -20, tint: 4 },
];

export const SEASONAL_THEMES: Readonly<Record<SeasonalThemeName, SeasonalTheme>> = {
  everyday: {
    name: "everyday",
    season: "everyday",
    label: "Everyday",
    description: "The school's own red, gold and silver board.",
    featuredSwoleBeary: "classic",
    scatter: [],
    driftMotion: "fall",
    drift: [],
  },
  "fall-leaves": {
    name: "fall-leaves",
    season: "fall",
    label: "Falling leaves",
    description:
      "A cool afternoon sky, a branch overhead, and leaves drifting down into the piles below.",
    featuredSwoleBeary: "cheer",
    scatter: FALL_LEAVES_SCATTER,
    driftMotion: "fall",
    drift: driftLeaves(14, { slowest: 26, fastest: 14 }),
  },
  "fall-pumpkins": {
    name: "fall-pumpkins",
    season: "fall",
    label: "Pumpkin patch",
    description:
      "A harvest field under a wide sky, with corn swaying at the fences and a scarecrow keeping watch.",
    featuredSwoleBeary: "football",
    scatter: FALL_PUMPKINS_SCATTER,
    driftMotion: "tumble",
    drift: driftLeaves(5, { slowest: 24, fastest: 16, laneFrom: 1, laneTo: 11 }),
  },
  "fall-foliage": {
    name: "fall-foliage",
    season: "fall",
    label: "Fall foliage",
    description:
      "Deep in the golden woods: a treeline down both sides under a lit-up canopy.",
    featuredSwoleBeary: "band",
    scatter: FALL_FOLIAGE_SCATTER,
    driftMotion: "fall",
    drift: driftLeaves(8, { slowest: 34, fastest: 24 }),
  },
};

export const SEASONAL_THEME_ORDER = [
  "everyday",
  "fall-leaves",
  "fall-pumpkins",
  "fall-foliage",
] as const satisfies readonly SeasonalThemeName[];

export const DEFAULT_SEASONAL_THEME: SeasonalThemeName = "everyday";

/**
 * Seasons in the order the teacher corner lists them, each with the Swole
 * Beary costumes it offers. Cheer, the marching band and football are fall
 * extracurriculars, so they lead under the fall themes; `everyday` is the
 * all-year season and keeps every costume available whatever the date.
 */
export const SEASON_ORDER = [
  { id: "everyday", label: "All year", swoleBearies: SWOLE_BEARY_ORDER },
  {
    id: "fall",
    label: "Fall",
    swoleBearies: ["classic", "cheer", "band", "football"],
  },
] as const satisfies readonly Season[];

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

export function season(id: SeasonName): Season {
  return SEASON_ORDER.find((entry) => entry.id === id) ?? SEASON_ORDER[0];
}

export function seasonalThemesFor(id: SeasonName): SeasonalTheme[] {
  return SEASONAL_THEME_ORDER
    .map((name) => SEASONAL_THEMES[name])
    .filter((theme) => theme.season === id);
}

/** The Swole Beary costumes a teacher can choose while this theme is on. */
export function swoleBeariesForTheme(
  value: unknown,
): readonly SwoleBearyName[] {
  return season(seasonalTheme(value).season).swoleBearies;
}

/**
 * The costume the board actually wears. A saved choice is kept whenever the
 * active theme offers it, so switching to a season and back brings the
 * teacher's own pick straight back; otherwise the theme's featured Beary
 * stands in rather than the board showing a costume from another season.
 */
export function resolvedSwoleBeary(
  themeValue: unknown,
  savedSwoleBeary: SwoleBearyName,
): SwoleBearyName {
  const theme = seasonalTheme(themeValue);
  return swoleBeariesForTheme(theme.name).includes(savedSwoleBeary)
    ? savedSwoleBeary
    : theme.featuredSwoleBeary;
}
