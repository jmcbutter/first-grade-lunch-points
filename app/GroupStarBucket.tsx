import type { CSSProperties } from "react";

type GroupStarBucketProps = {
  total: number;
  classCount: number;
  awardCount?: number;
  celebrationKey?: number;
};

export function GroupStarBucket({
  total,
  classCount,
  awardCount = 0,
  celebrationKey = 0,
}: GroupStarBucketProps) {
  const safeTotal = Math.max(0, Math.floor(total));
  const sharedGoal = Math.max(10, classCount * 5);
  const fillPercent = Math.min(100, (safeTotal / sharedGoal) * 100);
  const visibleDrops = Math.min(Math.max(0, Math.floor(awardCount)), 24);

  return (
    <div
      className={`group-star-bucket${visibleDrops > 0 ? " is-catching" : ""}`}
      style={{ "--group-fill": fillPercent / 100 } as CSSProperties}
      role="img"
      aria-label={`${safeTotal} stars earned together today. The shared celebration bucket is ${Math.round(fillPercent)} percent full.`}
    >
      <span className="group-star-bucket__handle" aria-hidden="true" />
      <div className="group-star-bucket__drops" aria-hidden="true">
        {Array.from({ length: visibleDrops }, (_, index) => (
          <i
            style={{
              "--group-drop-x": `${((index * 37) % 74) - 37}px`,
              "--group-drop-delay": `${index * 90}ms`,
            } as CSSProperties}
            key={`${celebrationKey}-${index}`}
          >
            ★
          </i>
        ))}
      </div>
      <span className="group-star-bucket__back" aria-hidden="true" />
      <span className="group-star-bucket__fill" aria-hidden="true">
        <i /><i /><i />
      </span>
      <span className="group-star-bucket__shine" aria-hidden="true" />
      <span className="group-star-bucket__front" aria-hidden="true" />
      <span className="group-star-bucket__count" aria-hidden="true">
        <strong>{safeTotal}</strong>
        <small>stars together</small>
      </span>
      {visibleDrops > 0 ? (
        <span className="group-star-bucket__sparkles" aria-hidden="true">
          <i>◆</i><i>●</i><i>◆</i><i>●</i><i>◆</i><i>●</i>
        </span>
      ) : null}
    </div>
  );
}
