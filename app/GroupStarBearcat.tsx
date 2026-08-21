import type { CSSProperties } from "react";
import Image from "next/image";
import type { BearyThresholds } from "./beary-thresholds";
import { BEARY_STAGE_LABELS, bearyStageProgress } from "./beary-stages";

type GroupStarBearcatProps = {
  total: number;
  thresholds: BearyThresholds;
  awardCount?: number;
  celebrationKey?: number;
};

export function GroupStarBearcat({
  total,
  thresholds,
  awardCount = 0,
  celebrationKey = 0,
}: GroupStarBearcatProps) {
  const safeTotal = Math.max(0, Math.floor(total));
  const progress = bearyStageProgress(safeTotal, thresholds);
  const stageLabel = BEARY_STAGE_LABELS[progress.stage];
  const nextStageLabel = progress.nextStage ? BEARY_STAGE_LABELS[progress.nextStage] : null;
  const progressValue = progress.stage === "swole"
    ? thresholds.swole
    : Math.min(progress.goal, Math.max(progress.start, safeTotal));
  const growthRange: Record<typeof progress.stage, [number, number]> = {
    baby: [0.54, 0.64],
    toddler: [0.64, 0.74],
    kid: [0.74, 0.84],
    teen: [0.84, 0.94],
    adult: [0.94, 1.04],
    swole: [1.1, 1.1],
  };
  const [growthStart, growthEnd] = growthRange[progress.stage];
  const growth = growthStart + (growthEnd - growthStart) * progress.fillRatio;
  // Each stage has a different silhouette, so keep the feeding stars aimed at
  // the mouth instead of using one body-size estimate for every illustration.
  const mouthDistanceFromBottom: Record<typeof progress.stage, number> = {
    baby: 114,
    toddler: 117,
    kid: 133,
    teen: 161,
    adult: 164,
    swole: 154,
  };
  const mouthY = 280 - mouthDistanceFromBottom[progress.stage] * growth;
  const visibleDrops = Math.min(Math.max(0, Math.floor(awardCount)), 12);
  const accessibleLabel = nextStageLabel
    ? `${stageLabel} has eaten ${safeTotal} stars today. ${progress.starsToNext} more ${progress.starsToNext === 1 ? "star" : "stars"} to become ${nextStageLabel}.`
    : `${stageLabel} has eaten ${safeTotal} stars today and reached the biggest stage.`;

  return (
    <div
      className={`group-star-bearcat group-star-bearcat--${progress.stage}${visibleDrops > 0 ? " is-feeding" : ""}`}
      data-beary-stage={progress.stage}
      style={{
        "--bearcat-fill": progress.fillRatio,
        "--bearcat-growth": growth,
        "--bearcat-mouth-y": `${mouthY}px`,
        "--bearcat-feed-count": Math.max(visibleDrops, 1),
      } as CSSProperties}
      role="group"
      aria-label={accessibleLabel}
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
          <span className="group-star-bearcat__art" key={`beary-${progress.stage}-${celebrationKey}`}>
            <Image
              className="group-star-bearcat__frame group-star-bearcat__frame--closed"
              src={`/beary-${progress.stage}-closed.png`}
              width="1199"
              height="1312"
              alt=""
              draggable="false"
              priority
              unoptimized
            />
            <Image
              className="group-star-bearcat__frame group-star-bearcat__frame--open"
              src={`/beary-${progress.stage}-open.png`}
              width="1201"
              height="1310"
              alt=""
              draggable="false"
              priority
              unoptimized
            />
          </span>
        </div>
        {visibleDrops > 0 ? (
          <span className="group-star-bearcat__sparkles">
            <i>◆</i><i>●</i><i>◆</i><i>●</i><i>◆</i><i>●</i>
          </span>
        ) : null}
      </div>

      <div className="group-star-bearcat__level" aria-hidden="true">
        <strong>{stageLabel}</strong>
        <small>
          {nextStageLabel
            ? `${progress.starsToNext} ★ to ${nextStageLabel}`
            : "Biggest Beary!"}
        </small>
      </div>

      <div className="group-star-bearcat__meter">
        <div
          className="group-star-bearcat__track"
          role="progressbar"
          aria-label={nextStageLabel ? `Progress from ${stageLabel} to ${nextStageLabel}` : `${stageLabel} is fully grown`}
          aria-valuemin={progress.stage === "swole" ? 0 : progress.start}
          aria-valuenow={progressValue}
          aria-valuemax={progress.goal}
          aria-valuetext={nextStageLabel ? `${progress.starsToNext} stars until ${nextStageLabel}` : "Biggest stage reached"}
        >
          <span className="group-star-bearcat__fill" />
          <i aria-hidden="true">⭐</i>
        </div>
      </div>
    </div>
  );
}
