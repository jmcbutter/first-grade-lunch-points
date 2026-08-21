import type { CSSProperties } from "react";

type GroupStarBearcatProps = {
  total: number;
  classCount: number;
  awardCount?: number;
  celebrationKey?: number;
};

export function GroupStarBearcat({
  total,
  classCount,
  awardCount = 0,
  celebrationKey = 0,
}: GroupStarBearcatProps) {
  const safeTotal = Math.max(0, Math.floor(total));
  const sharedGoal = Math.max(10, classCount * 5);
  const fillRatio = Math.min(1, safeTotal / sharedGoal);
  const growth = 0.64 + fillRatio * 0.42;
  const mouthY = 192 - fillRatio * 58;
  const visibleDrops = Math.min(Math.max(0, Math.floor(awardCount)), 12);

  return (
    <div
      className={`group-star-bearcat${visibleDrops > 0 ? " is-feeding" : ""}`}
      style={{
        "--bearcat-fill": fillRatio,
        "--bearcat-growth": growth,
        "--bearcat-mouth-y": `${mouthY}px`,
        "--bearcat-feed-count": Math.max(visibleDrops, 1),
      } as CSSProperties}
      role="group"
      aria-label="Whole group bearcat"
    >
      <div className="group-star-bearcat__stage" aria-hidden="true">
        <div className="group-star-bearcat__drops">
          {Array.from({ length: visibleDrops }, (_, index) => (
            <i
              style={{
                "--bearcat-drop-x": `${((index * 47) % 112) - 56}px`,
                "--bearcat-drop-delay": `${index * 95}ms`,
              } as CSSProperties}
              key={`${celebrationKey}-${index}`}
            >
              ⭐
            </i>
          ))}
        </div>
        <div className="group-star-bearcat__mascot">
          <img
            src="/baby-bearcat.png"
            width="1200"
            height="1310"
            alt=""
            draggable="false"
          />
        </div>
        {visibleDrops > 0 ? (
          <span className="group-star-bearcat__sparkles">
            <i>◆</i><i>●</i><i>◆</i><i>●</i><i>◆</i><i>●</i>
          </span>
        ) : null}
      </div>

      <div className="group-star-bearcat__meter">
        <div
          className="group-star-bearcat__track"
          role="progressbar"
          aria-label="Stars fed to the group bearcat"
          aria-valuemin={0}
          aria-valuenow={Math.min(safeTotal, sharedGoal)}
          aria-valuemax={sharedGoal}
        >
          <span className="group-star-bearcat__fill" />
          <i aria-hidden="true">⭐</i>
        </div>
        <div className="group-star-bearcat__count" aria-hidden="true">
          <strong>{safeTotal}</strong>
          <small>stars fed</small>
        </div>
      </div>
    </div>
  );
}
