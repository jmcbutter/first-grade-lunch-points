import type { CSSProperties } from "react";
import {
  seasonalTheme,
  type SeasonalDecorShape,
  type SeasonalThemeName,
} from "./seasonal-themes";

const WHEAT_GRAIN_HEIGHTS = [16, 24, 32, 40];

/**
 * Every decoration is drawn on the same 64×64 grid in `currentColor`, so one
 * shape works as a thumbnail in the teacher corner and as a projector-sized
 * decoration on the kid board. Lines that suggest a ridge or a vein use the
 * shared shade stroke instead of a color of their own.
 */
export function SeasonalShape({ shape }: { shape: SeasonalDecorShape }) {
  return (
    <svg viewBox="0 0 64 64" focusable="false" aria-hidden="true">
      {shape === "maple-leaf" ? (
        <>
          <path d="M32 3 38 17 47 11 44 25 58 22 49 32 61 39 46 41 51 55 36 47 34 61 30 61 28 47 13 55 18 41 3 39 15 32 6 22 20 25 17 11 26 17Z" />
          <path className="seasonal-decor__vein" d="M32 58V20m0 10 9-9m-9 17-11-11" />
        </>
      ) : null}

      {shape === "oak-leaf" ? (
        <>
          <path d="M32 3c-6 5-8 9-7 14-5-2-9 1-8 6-5 0-7 4-4 8-4 2-4 7 0 9-2 5 1 10 6 9 2 5 8 7 13 3 5 4 11 2 13-3 5 1 8-4 6-9 4-2 4-7 0-9 3-4 1-8-4-8 1-5-3-8-8-6 1-5-1-9-7-14Z" />
          <path className="seasonal-decor__vein" d="M32 61V14" />
        </>
      ) : null}

      {shape === "acorn" ? (
        <>
          <path d="M14 24c0 15 8 28 18 28s18-13 18-28Z" />
          <path d="M32 6c-11 0-20 5-20 11 0 4 9 7 20 7s20-3 20-7c0-6-9-11-20-11Z" />
          <path d="M30 1h4v6h-4z" />
        </>
      ) : null}

      {shape === "pumpkin" ? (
        <>
          <path d="M31 17V9c0-3 3-6 7-6v5c-2 0-3 1-3 3v6Z" />
          <ellipse cx="32" cy="39" rx="28" ry="22" />
          <path
            className="seasonal-decor__vein"
            d="M20 21c-4 6-6 12-6 18s2 12 6 18M44 21c4 6 6 12 6 18s-2 12-6 18M32 18v42"
          />
        </>
      ) : null}

      {shape === "squash" ? (
        <>
          <path d="M30 1h4v5h-4z" />
          <path d="M32 3c-3 0-6 3-6 7v18c-8 3-13 11-13 19 0 9 8 15 19 15s19-6 19-15c0-8-5-16-13-19V10c0-4-3-7-6-7Z" />
          <path className="seasonal-decor__vein" d="M25 40c-4 4-6 9-6 14" />
        </>
      ) : null}

      {shape === "wheat" ? (
        <>
          <path className="seasonal-decor__vein" d="M32 63V14" />
          <ellipse cx="32" cy="9" rx="4.5" ry="9" />
          {WHEAT_GRAIN_HEIGHTS.map((height) => (
            <g key={height}>
              <ellipse
                cx="24"
                cy={height}
                rx="4.5"
                ry="8"
                transform={`rotate(-32 24 ${height})`}
              />
              <ellipse
                cx="40"
                cy={height}
                rx="4.5"
                ry="8"
                transform={`rotate(32 40 ${height})`}
              />
            </g>
          ))}
        </>
      ) : null}

      {shape === "canopy" ? (
        <g>
          <circle cx="20" cy="34" r="18" />
          <circle cx="41" cy="28" r="20" />
          <circle cx="30" cy="17" r="15" />
          <circle cx="48" cy="43" r="14" />
          <circle cx="14" cy="46" r="12" />
        </g>
      ) : null}
    </svg>
  );
}

/**
 * A theme dresses the board in two layers. The still scatter sits behind the
 * scoreboard, where it fills the margins a projector leaves around the cards.
 * The drifting leaves pass in front of everything, because a leaf falling
 * behind the scoreboard would never be seen — they are faint and untouchable,
 * and the board drops them outright when celebrations are off or the display
 * asks for reduced motion, so a frozen leaf never hangs in mid-air.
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
            } as CSSProperties}
            key={`${piece.shape}-${index}`}
          >
            <SeasonalShape shape={piece.shape} />
          </span>
        ))}
      </div>

      {active.drift.length > 0 ? (
        <div className="seasonal-drift" aria-hidden="true">
          {active.drift.map((leaf, index) => (
            <i
              data-tint={leaf.tint}
              style={{
                "--drift-x": `${leaf.x}%`,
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
 * theme's own wash, with the first three decorations from its scatter lined
 * up on the baseline. Each theme leads with what makes it itself — leaves,
 * a harvest row, or three treetops — so no two cards preview alike.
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
