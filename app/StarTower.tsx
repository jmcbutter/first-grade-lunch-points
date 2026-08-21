import type { CSSProperties } from "react";

export const STAR_TOWER_MIN_HEIGHT = 440;
const CONFETTI_BITS = 10;

type StarTowerProps = {
  count: number;
  scaleCount: number;
  awardDelta?: number;
  celebrationKey?: number;
  label: string;
};

function towerMetrics(count: number) {
  const size = Math.max(24, 56 - Math.max(0, count - 6) * 1.6);
  return { size, step: size * 0.9 };
}

export function StarTower({
  count,
  scaleCount,
  awardDelta = 0,
  celebrationKey = 0,
  label,
}: StarTowerProps) {
  const safeCount = Math.max(0, Math.floor(count));
  const safeScaleCount = Math.max(safeCount, Math.floor(scaleCount));
  const safeDelta = Math.min(Math.max(0, Math.floor(awardDelta)), safeCount, 12);
  const firstNewStar = safeCount - safeDelta;
  const { size, step } = towerMetrics(safeScaleCount);

  return (
    <div
      className={`star-tower${safeDelta > 0 ? " is-celebrating" : ""}`}
      role="img"
      aria-label={label}
    >
      {Array.from({ length: safeCount }, (_, index) => {
        const isNew = index >= firstNewStar;
        const newIndex = isNew ? index - firstNewStar : -1;
        const fitRatio = safeScaleCount <= 1 ? 0 : index / (safeScaleCount - 1);
        const bottom = `min(${index * step}px, calc(${fitRatio * 100}% - ${fitRatio * (size + 8)}px))`;
        return (
          <span
            className={`star-tower__star${isNew ? " is-new" : ""}`}
            style={{
              "--tower-star-size": `${size}px`,
              "--tower-star-bottom": bottom,
              "--tower-drop-start": "calc(var(--tower-star-bottom) - var(--tower-height) - 16px)",
              "--tower-drop-delay": `${newIndex * 160}ms`,
            } as CSSProperties}
            key={isNew ? `${celebrationKey}-${index}` : index}
          >
            <span className="star-tower__glyph" aria-hidden="true">
              <span className="star-tower__symbol">⭐</span>
            </span>
            {isNew ? (
              <span className="star-tower__confetti" aria-hidden="true">
                {Array.from({ length: CONFETTI_BITS }, (_, bit) => <i key={bit} />)}
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}
