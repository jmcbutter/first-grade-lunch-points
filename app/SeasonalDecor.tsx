import type { CSSProperties, ReactNode } from "react";
import {
  seasonalTheme,
  type SeasonalDecorShape,
  type SeasonalThemeName,
} from "./seasonal-themes";

/**
 * The maple silhouette, kept on its own so the branch can hang the same leaf
 * its theme is scattering everywhere else.
 */
const MAPLE_LEAF =
  "M32 3 38 17 47 11 44 25 58 22 49 32 61 39 46 41 51 55 36 47 34 61 30 61 28 47 13 55 18 41 3 39 15 32 6 22 20 25 17 11 26 17Z";

const WHEAT_GRAIN_HEIGHTS = [16, 24, 32, 40];

/** The four arching blades of one stalk of corn, top pair to bottom pair. */
const CORN_BLADES = [
  "M31 22C20 17 11 23 4 36c11 3 21-2 27-14Z",
  "M33 30c11-5 20 1 27 14-11 3-21-2-27-14Z",
  "M31 40C21 36 13 41 7 52c10 3 19-2 24-12Z",
  "M33 48c10-4 18 1 24 12-10 3-19-2-24-12Z",
];

/**
 * Every decoration is drawn on the same 64×64 grid in `currentColor`, so one
 * shape works as a thumbnail in the teacher corner and as a projector-sized
 * piece of scenery on the kid board. Standing scenery rests on the bottom
 * edge of that grid. Lines that suggest a ridge, a vein or a twig use the
 * shared shade stroke instead of a color of their own.
 */
export function SeasonalShape({ shape }: { shape: SeasonalDecorShape }) {
  const shapes: Record<SeasonalDecorShape, ReactNode> = {
    "maple-leaf": (
      <>
        <path d={MAPLE_LEAF} />
        <path className="seasonal-decor__vein" d="M32 58V20m0 10 9-9m-9 17-11-11" />
      </>
    ),

    "oak-leaf": (
      <>
        <path d="M32 3c-6 5-8 9-7 14-5-2-9 1-8 6-5 0-7 4-4 8-4 2-4 7 0 9-2 5 1 10 6 9 2 5 8 7 13 3 5 4 11 2 13-3 5 1 8-4 6-9 4-2 4-7 0-9 3-4 1-8-4-8 1-5-3-8-8-6 1-5-1-9-7-14Z" />
        <path className="seasonal-decor__vein" d="M32 61V14" />
      </>
    ),

    acorn: (
      <>
        <path d="M14 24c0 15 8 28 18 28s18-13 18-28Z" />
        <path d="M32 6c-11 0-20 5-20 11 0 4 9 7 20 7s20-3 20-7c0-6-9-11-20-11Z" />
        <path className="seasonal-decor__bark" d="M30 1h4v6h-4z" />
      </>
    ),

    /* A drift of leaves banked up against the bottom of the board. */
    "leaf-pile": (
      <>
        <path d="M0 64c1-10 7-16 15-17 2-8 10-12 18-9 6-6 16-4 20 3 7 1 11 7 11 23Z" />
        <path
          className="seasonal-decor__vein"
          d="M8 58c6-4 13-5 19-3m5-8c6-2 12-1 17 2m-9 9c5-2 10-2 15 0"
        />
      </>
    ),

    /* A limb reaching in over the board, still holding a few leaves. */
    branch: (
      <>
        <path d="M0 3c17 1 30 6 41 16 7 6 14 10 23 11v7C51 36 42 31 34 24 24 15 14 11 0 10Z" />
        <path
          className="seasonal-decor__vein"
          d="M15 11c-2 7-6 12-12 16M30 18c0 8-3 14-9 18M47 29c1 8-2 13-8 18"
        />
        <g transform="translate(-3 25) scale(0.26)">
          <path d={MAPLE_LEAF} />
        </g>
        <g transform="translate(14 34) scale(0.22)">
          <path d={MAPLE_LEAF} />
        </g>
        <g transform="translate(33 45) scale(0.24)">
          <path d={MAPLE_LEAF} />
        </g>
      </>
    ),

    pumpkin: (
      <>
        <path className="seasonal-decor__bark" d="M31 17V9c0-3 3-6 7-6v5c-2 0-3 1-3 3v6Z" />
        <ellipse cx="32" cy="41" rx="28" ry="22" />
        <path
          className="seasonal-decor__vein"
          d="M20 23c-4 6-6 12-6 18s2 12 6 18M44 23c4 6 6 12 6 18s-2 12-6 18M32 20v42"
        />
      </>
    ),

    squash: (
      <>
        <path className="seasonal-decor__bark" d="M30 2h4v5h-4z" />
        <path d="M32 4c-3 0-6 3-6 7v18c-8 3-13 11-13 19 0 9 8 15 19 15s19-6 19-15c0-8-5-16-13-19V11c0-4-3-7-6-7Z" />
        <path className="seasonal-decor__vein" d="M25 41c-4 4-6 9-6 14" />
      </>
    ),

    wheat: (
      <>
        <path className="seasonal-decor__vein" d="M32 64V14" />
        <ellipse cx="32" cy="9" rx="4.5" ry="9" />
        {WHEAT_GRAIN_HEIGHTS.map((height) => (
          <g key={height}>
            <ellipse cx="24" cy={height} rx="4.5" ry="8" transform={`rotate(-32 24 ${height})`} />
            <ellipse cx="40" cy={height} rx="4.5" ry="8" transform={`rotate(32 40 ${height})`} />
          </g>
        ))}
      </>
    ),

    /* Field corn: a tall stalk, arching blades, and one ripening ear. */
    "corn-stalk": (
      <>
        <path className="seasonal-decor__vein" d="M32 64V8" />
        <path d="M32 10c-2-5-1-8 1-10 2 3 2 7-1 10Z" />
        {CORN_BLADES.map((blade) => (
          <path d={blade} key={blade} />
        ))}
        <ellipse cx="40" cy="36" rx="5" ry="10" transform="rotate(20 40 36)" />
      </>
    ),

    "hay-bale": (
      <>
        <rect x="3" y="26" width="58" height="36" rx="7" />
        <path
          className="seasonal-decor__vein"
          d="M3 38h58M3 50h58M22 27v34M42 27v34"
        />
      </>
    ),

    /* A friendly field scarecrow: straw hat, shirt on a crossbar, one post. */
    scarecrow: (
      <>
        <path d="M23 2h18v9H23z" />
        <path d="M14 10h36v4H14z" />
        <circle cx="32" cy="20" r="7" />
        <path className="seasonal-decor__bark" d="M29 44h6v20h-6z" />
        <path d="M22 26h20v19H22z" />
        <path d="M5 29h54v5H5z" />
        <path
          className="seasonal-decor__vein"
          d="M5 30 1 25m4 8-4 3m54-11 4-5m-4 8 4 3M25 45l-3 7m9-7v7m8-7 3 7"
        />
      </>
    ),

    /* One tree of the treeline: a lumpy crown over a forked bare trunk. */
    tree: (
      <>
        <path
          className="seasonal-decor__bark"
          d="M28 64V44c-6-4-10-10-12-18 6 4 10 9 12 15V22h8v14c3-7 7-12 14-16-2 9-7 16-14 20v24Z"
        />
        <g>
          <circle cx="32" cy="21" r="19" />
          <circle cx="15" cy="29" r="12" />
          <circle cx="49" cy="29" r="12" />
          <circle cx="23" cy="11" r="10" />
          <circle cx="43" cy="12" r="10" />
        </g>
      </>
    ),

    canopy: (
      <g>
        <circle cx="20" cy="34" r="18" />
        <circle cx="41" cy="28" r="20" />
        <circle cx="30" cy="17" r="15" />
        <circle cx="48" cy="43" r="14" />
        <circle cx="14" cy="46" r="12" />
      </g>
    ),
  };

  return (
    <svg viewBox="0 0 64 64" focusable="false" aria-hidden="true">
      {shapes[shape]}
    </svg>
  );
}

/**
 * A theme dresses the board in two layers. The still scenery sits behind the
 * scoreboard, in the margins a projector leaves around the cards. The loose
 * leaves cross in front of everything, because a leaf travelling behind the
 * scoreboard would never be seen — they are faint and untouchable, and the
 * board drops them outright when celebrations are off or the display asks for
 * reduced motion, so a frozen leaf never hangs in mid-air.
 */
export function SeasonalDecor({ theme }: { theme: SeasonalThemeName }) {
  const active = seasonalTheme(theme);
  if (active.scatter.length === 0 && active.drift.length === 0) return null;

  return (
    <>
      <div className="seasonal-decor" aria-hidden="true">
        {active.scatter.map((piece, index) => (
          <span
            className="seasonal-decor__piece"
            data-shape={piece.shape}
            data-anchor={piece.anchor}
            data-tint={piece.tint}
            style={{
              "--piece-x": `${piece.x}%`,
              "--piece-y": `${piece.y}%`,
              "--piece-size": `${piece.size}vmin`,
              "--piece-rotate": `${piece.rotate}deg`,
              "--piece-beat": `${6 + (index % 5)}s`,
              "--piece-offbeat": `${index * 0.7}s`,
            } as CSSProperties}
            key={`${piece.shape}-${index}`}
          >
            <SeasonalShape shape={piece.shape} />
          </span>
        ))}
      </div>

      {active.drift.length > 0 ? (
        <div className="seasonal-drift" data-motion={active.driftMotion} aria-hidden="true">
          {active.drift.map((leaf, index) => (
            <i
              data-tint={leaf.tint}
              style={{
                "--drift-lane": `${leaf.lane}%`,
                "--drift-size": `${leaf.size}vmin`,
                "--drift-duration": `${leaf.duration}s`,
                "--drift-delay": `${leaf.delay}s`,
                "--drift-sway": `${leaf.sway}vmin`,
                "--drift-spin": `${leaf.spin}deg`,
              } as CSSProperties}
              key={`${leaf.shape}-${index}`}
            >
              <SeasonalShape shape={leaf.shape} />
            </i>
          ))}
        </div>
      ) : null}
    </>
  );
}

/**
 * The still picture of a theme shown on its card in the teacher corner: the
 * theme's own wash, with the first three pieces of its scenery lined up on
 * the baseline. Each theme leads with what makes it itself — a branch over
 * the leaf piles, corn and a scarecrow, or a stand of trees — so no two cards
 * preview alike.
 */
export function SeasonalThemePreview({ theme }: { theme: SeasonalThemeName }) {
  const active = seasonalTheme(theme);

  return (
    <span className="season-preview" data-seasonal-theme={active.name} aria-hidden="true">
      {active.season === "everyday" ? <b className="season-preview__star">★</b> : null}
      {active.scatter.slice(0, 3).map((piece, index) => (
        <span data-shape={piece.shape} data-tint={piece.tint} key={`${piece.shape}-${index}`}>
          <SeasonalShape shape={piece.shape} />
        </span>
      ))}
    </span>
  );
}
