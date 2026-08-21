"use client";

import Image from "next/image";
import type { AnimationEvent, CSSProperties } from "react";
import { useLayoutEffect, useRef, useState } from "react";
import type { BearyAnimationState } from "./beary-animation";
import type { BearyThresholds } from "./beary-thresholds";
import {
  BEARY_STAGE_LABELS,
  BEARY_STAGE_VISUALS,
  SWOLE_CATCH_POSE,
  bearyStageProgressFor,
  type BearyStage,
} from "./beary-stages";

type GroupStarBearcatProps = {
  actualTotal: number;
  thresholds: BearyThresholds;
  presentation: BearyAnimationState;
  motionEnabled: boolean;
  onFeedAnimationEnd: (phaseToken: number) => void;
  onFanfareAnimationEnd: (phaseToken: number) => void;
  onSwoleActionAnimationEnd: (phaseToken: number) => void;
};

type ThrowPath = {
  id: string;
  startX: number;
  startY: number;
  catchX: number;
  catchY: number;
  arcX: number;
  arcY: number;
  targetX: number;
  targetY: number;
  delay: number;
};

const BEARY_IMAGE_DIMENSIONS: Record<BearyStage, {
  closed: { width: number; height: number };
  open: { width: number; height: number };
}> = {
  baby: { closed: { width: 1199, height: 1312 }, open: { width: 1201, height: 1310 } },
  toddler: { closed: { width: 1203, height: 1308 }, open: { width: 1205, height: 1306 } },
  kid: { closed: { width: 1208, height: 1302 }, open: { width: 1210, height: 1300 } },
  teen: { closed: { width: 1024, height: 1536 }, open: { width: 1024, height: 1536 } },
  adult: { closed: { width: 1024, height: 1536 }, open: { width: 1024, height: 1536 } },
  swole: { closed: { width: 1312, height: 1199 }, open: { width: 1305, height: 1205 } },
};

function stageGrowth(stage: BearyStage, total: number, thresholds: BearyThresholds) {
  const progress = bearyStageProgressFor(stage, total, thresholds);
  const visual = BEARY_STAGE_VISUALS[stage];
  return visual.growthStart + (visual.growthEnd - visual.growthStart) * progress.fillRatio;
}

function figureStyle(stage: BearyStage, total: number, thresholds: BearyThresholds) {
  const visual = BEARY_STAGE_VISUALS[stage];
  return {
    "--bearcat-figure-growth": stageGrowth(stage, total, thresholds),
    "--bearcat-frame-scale": visual.frameScale,
    "--bearcat-figure-x": `${visual.sceneOffsetX}px`,
  } as CSSProperties;
}

function BearyFigure({
  stage,
  total,
  thresholds,
  variant,
  phaseToken,
  onAnimationEnd,
}: {
  stage: BearyStage;
  total: number;
  thresholds: BearyThresholds;
  variant: "shown" | "incoming";
  phaseToken: number;
  onAnimationEnd?: (event: AnimationEvent<HTMLSpanElement>) => void;
}) {
  const dimensions = BEARY_IMAGE_DIMENSIONS[stage];
  return (
    <span
      className={`group-star-bearcat__figure group-star-bearcat__figure--${variant}`}
      style={figureStyle(stage, total, thresholds)}
      key={`${variant}-${stage}-${phaseToken}`}
    >
      <span className="group-star-bearcat__art" onAnimationEnd={onAnimationEnd}>
        <Image
          className="group-star-bearcat__frame group-star-bearcat__frame--closed"
          src={`/beary-${stage}-closed.png`}
          width={dimensions.closed.width}
          height={dimensions.closed.height}
          alt=""
          draggable="false"
          priority
          unoptimized
        />
        <Image
          className="group-star-bearcat__frame group-star-bearcat__frame--open"
          src={`/beary-${stage}-open.png`}
          width={dimensions.open.width}
          height={dimensions.open.height}
          alt=""
          draggable="false"
          priority
          unoptimized
        />
      </span>
    </span>
  );
}

export function GroupStarBearcat({
  actualTotal,
  thresholds,
  presentation,
  motionEnabled,
  onFeedAnimationEnd,
  onFanfareAnimationEnd,
  onSwoleActionAnimationEnd,
}: GroupStarBearcatProps) {
  const safeTotal = Math.max(0, Math.floor(actualTotal));
  const stageRef = useRef<HTMLDivElement>(null);
  const [throwPaths, setThrowPaths] = useState<ThrowPath[]>([]);
  const shownStage = presentation.shownStage;
  const incomingStage = presentation.incomingStage;
  const visualTotal = presentation.phase === "idle"
    ? safeTotal
    : presentation.cycleTargetTotal;
  const progress = bearyStageProgressFor(shownStage, visualTotal, thresholds);
  const shownVisual = BEARY_STAGE_VISUALS[shownStage];
  const growth = stageGrowth(shownStage, visualTotal, thresholds);
  const mouthX = shownVisual.mouthOffsetX * growth;
  const mouthY = 280 - shownVisual.mouthDistanceFromBottom * growth;
  const nextStageLabel = progress.nextStage ? BEARY_STAGE_LABELS[progress.nextStage] : null;
  const stageLabel = BEARY_STAGE_LABELS[shownStage];
  const incomingStageLabel = incomingStage ? BEARY_STAGE_LABELS[incomingStage] : null;
  const visibleDrops = presentation.phase === "feeding" ? presentation.feedCount : 0;
  const isSwoleArrival = presentation.phase === "fanfare" && incomingStage === "swole";
  const isSwoleAction = presentation.phase === "swole-action";
  const progressValue = shownStage === "swole"
    ? thresholds.swole
    : Math.min(progress.goal, Math.max(progress.start, visualTotal));

  useLayoutEffect(() => {
    if (!isSwoleAction || !motionEnabled || !stageRef.current) {
      setThrowPaths((current) => current.length > 0 ? [] : current);
      return;
    }

    const stageRect = stageRef.current.getBoundingClientRect();
    const catchX = stageRect.left + stageRect.width / 2 + shownVisual.sceneOffsetX + mouthX + SWOLE_CATCH_POSE.mouthOffsetX;
    const catchY = stageRect.top + mouthY + SWOLE_CATCH_POSE.mouthOffsetY;
    const expandedTargets = presentation.activeTargets.flatMap(({ id, delta }) =>
      Array.from({ length: Math.min(Math.max(0, delta), 6) }, () => id),
    ).slice(0, 6);
    const targetIds: Array<number | null> = expandedTargets.length > 0
      ? expandedTargets
      : Array.from({ length: Math.min(Math.max(1, presentation.feedCount), 6) }, () => null);
    const boardRect = document.querySelector<HTMLElement>(".scoreboard")?.getBoundingClientRect();

    setThrowPaths(targetIds.map((classroomId, index) => {
      const targetNode = classroomId === null
        ? null
        : document.querySelector<HTMLElement>(
          `[data-classroom-id="${classroomId}"] [data-star-target]`,
        );
      const targetRect = targetNode?.getBoundingClientRect();
      const fallbackX = boardRect
        ? boardRect.left + boardRect.width * (0.18 + (index % 4) * 0.2)
        : Math.max(60, catchX - 360 + index * 55);
      const fallbackY = boardRect
        ? boardRect.top + boardRect.height * 0.78
        : catchY + 80;
      return {
        id: `${presentation.phaseToken}-${classroomId ?? "board"}-${index}`,
        startX: catchX + ((index * 37) % 90) - 45,
        startY: Math.max(-72, stageRect.top - 110 - (index % 3) * 28),
        catchX,
        catchY,
        arcX: (catchX + (targetRect ? targetRect.left + targetRect.width / 2 : fallbackX)) / 2,
        arcY: (catchY + (targetRect ? targetRect.top + targetRect.height / 2 : fallbackY)) / 2 - 120,
        targetX: targetRect ? targetRect.left + targetRect.width / 2 : fallbackX,
        targetY: targetRect ? targetRect.top + targetRect.height / 2 : fallbackY,
        delay: index * 90,
      };
    }));
  }, [
    isSwoleAction,
    motionEnabled,
    mouthX,
    mouthY,
    presentation.activeTargets,
    presentation.feedCount,
    presentation.phaseToken,
    shownVisual.sceneOffsetX,
  ]);

  const classes = [
    "group-star-bearcat",
    `group-star-bearcat--${shownStage}`,
    presentation.phase === "feeding" ? "is-feeding" : "",
    presentation.phase === "fanfare" ? "is-fanfare" : "",
    isSwoleArrival ? "is-swole-arrival" : "",
    isSwoleAction ? "is-swole-action" : "",
  ].filter(Boolean).join(" ");

  const accessibleLabel = presentation.phase === "fanfare" && incomingStageLabel
    ? `Beary is growing from ${stageLabel} into ${incomingStageLabel} after eating ${visualTotal} stars today.`
    : isSwoleAction
      ? `Swole Beary is catching and throwing ${presentation.feedCount} new ${presentation.feedCount === 1 ? "star" : "stars"} to the classroom columns.`
      : presentation.phase === "feeding"
        ? `${stageLabel} is eating new stars and will have eaten ${visualTotal} stars today after this snack.`
      : nextStageLabel
        ? `${stageLabel} has eaten ${safeTotal} stars today. ${progress.starsToNext} more ${progress.starsToNext === 1 ? "star" : "stars"} to become ${nextStageLabel}.`
        : `${stageLabel} has eaten ${safeTotal} stars today and reached the biggest stage.`;

  function handleFigureAnimation(event: AnimationEvent<HTMLSpanElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.animationName === "bearcatNibble") {
      onFeedAnimationEnd(presentation.phaseToken);
    } else if (event.animationName === "bearyStageArrive" || event.animationName === "swolePowerUp") {
      onFanfareAnimationEnd(presentation.phaseToken);
    } else if (event.animationName === "swoleJumpCatchThrow") {
      onSwoleActionAnimationEnd(presentation.phaseToken);
    }
  }

  return (
    <div
      className={classes}
      data-beary-stage={shownStage}
      data-beary-phase={presentation.phase}
      data-beary-token={presentation.phaseToken}
      data-beary-incoming-stage={incomingStage ?? undefined}
      style={{
        "--bearcat-fill": progress.fillRatio,
        "--bearcat-mouth-x": `${mouthX}px`,
        "--bearcat-mouth-y": `${mouthY}px`,
        "--bearcat-scene-x": `${shownVisual.sceneOffsetX}px`,
        "--bearcat-feed-count": Math.max(visibleDrops, 1),
      } as CSSProperties}
      role="group"
      aria-label={accessibleLabel}
    >
      <div className="group-star-bearcat__stage" ref={stageRef} aria-hidden="true">
        {visibleDrops > 0 ? (
          <div className="group-star-bearcat__drops">
            {Array.from({ length: visibleDrops }, (_, index) => (
              <i
                style={{
                  "--bearcat-drop-x": `${((index * 47) % 112) - 56}px`,
                  "--bearcat-drop-delay": `${index * 95}ms`,
                } as CSSProperties}
                key={`${presentation.phaseToken}-${index}`}
              >
                ⭐
              </i>
            ))}
          </div>
        ) : null}

        <div className="group-star-bearcat__mascot">
          <BearyFigure
            stage={shownStage}
            total={visualTotal}
            thresholds={thresholds}
            variant="shown"
            phaseToken={presentation.phaseToken}
            onAnimationEnd={handleFigureAnimation}
          />
          {presentation.phase === "fanfare" && incomingStage ? (
            <BearyFigure
              stage={incomingStage}
              total={presentation.cycleTargetTotal}
              thresholds={thresholds}
              variant="incoming"
              phaseToken={presentation.phaseToken}
              onAnimationEnd={handleFigureAnimation}
            />
          ) : null}
        </div>

        {visibleDrops > 0 ? (
          <span className="group-star-bearcat__sparkles">
            <i>◆</i><i>●</i><i>◆</i><i>●</i><i>◆</i><i>●</i>
          </span>
        ) : null}

        {presentation.phase === "fanfare" && incomingStageLabel ? (
          <span className="beary-stage-fanfare" key={`fanfare-${presentation.phaseToken}`}>
            <span className="beary-stage-fanfare__rays" />
            <span className="beary-stage-fanfare__bits">
              <i>★</i><i>◆</i><i>●</i><i>★</i><i>◆</i><i>●</i><i>★</i><i>◆</i>
            </span>
            <strong>{isSwoleArrival ? "MAX POWER!" : incomingStageLabel}</strong>
          </span>
        ) : null}

        {isSwoleArrival ? (
          <span className="swole-power-aura">
            <i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i>
          </span>
        ) : null}
      </div>

      {isSwoleAction && throwPaths.length > 0 ? (
        <div className="swole-star-flight" aria-hidden="true">
          {throwPaths.map((path) => (
            <i
              style={{
                "--swole-start-x": `${path.startX}px`,
                "--swole-start-y": `${path.startY}px`,
                "--swole-catch-x": `${path.catchX}px`,
                "--swole-catch-y": `${path.catchY}px`,
                "--swole-arc-x": `${path.arcX}px`,
                "--swole-arc-y": `${path.arcY}px`,
                "--swole-target-x": `${path.targetX}px`,
                "--swole-target-y": `${path.targetY}px`,
                "--swole-flight-delay": `${path.delay}ms`,
              } as CSSProperties}
              key={path.id}
            >
              ⭐
            </i>
          ))}
        </div>
      ) : null}

      <div className="group-star-bearcat__level" aria-hidden="true">
        <strong>
          {presentation.phase === "fanfare" && incomingStageLabel
            ? `${stageLabel} → ${incomingStageLabel}`
            : stageLabel}
        </strong>
        <small>
          {presentation.phase === "feeding" && progress.starsToNext === 0
            ? "Ready to grow!"
            : nextStageLabel
              ? `${progress.starsToNext} ★ to ${nextStageLabel}`
              : "Biggest Beary!"}
        </small>
      </div>

      <div className="group-star-bearcat__meter">
        <div
          className="group-star-bearcat__track"
          role="progressbar"
          aria-label={nextStageLabel ? `Progress from ${stageLabel} to ${nextStageLabel}` : `${stageLabel} is fully grown`}
          aria-valuemin={shownStage === "swole" ? 0 : progress.start}
          aria-valuenow={progressValue}
          aria-valuemax={progress.goal}
          aria-valuetext={nextStageLabel ? `${progress.starsToNext} stars until ${nextStageLabel}` : "Biggest stage reached"}
        >
          <span className="group-star-bearcat__fill" />
          <i aria-hidden="true">⭐</i>
        </div>
      </div>

      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {presentation.announcement}
      </span>
    </div>
  );
}
