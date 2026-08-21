"use client";

import Image from "next/image";
import type { AnimationEvent, CSSProperties } from "react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { BearyAnimationState } from "./beary-animation";
import type { BearyThresholds } from "./beary-thresholds";
import {
  BEARY_STAGE_LABELS,
  BEARY_STAGE_VISUALS,
  bearyStageProgressFor,
  type BearyStage,
} from "./beary-stages";
import {
  SWOLE_POSE_ASSETS,
  SWOLE_POSE_SCENE_MS,
  SWOLE_POSE_TIMELINES,
  type SwoleScreenMode,
} from "./swole-poses";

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

type SwoleScreenLayout = {
  homeX: number;
  homeY: number;
  homeScale: number;
  catchAnchorX: number;
  catchAnchorY: number;
  catchMouthX: number;
  catchMouthY: number;
  screenScale: number;
  sweepLeftX: number;
  sweepLeftY: number;
  sweepRightX: number;
  sweepRightY: number;
  throwX: number;
  throwY: number;
  paths: ThrowPath[];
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

const subscribeToClient = () => () => undefined;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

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

function SwoleScreenFigure({
  mode,
  phaseToken,
  layout,
  onAnimationEnd,
}: {
  mode: SwoleScreenMode;
  phaseToken: number;
  layout: SwoleScreenLayout;
  onAnimationEnd: (event: AnimationEvent<HTMLSpanElement>) => void;
}) {
  const sceneDuration = SWOLE_POSE_SCENE_MS[mode];
  const poseWindows = SWOLE_POSE_TIMELINES[mode];
  return (
    <span
      className={`swole-screen-scene__figure swole-screen-scene__figure--${mode}`}
      style={{
        "--swole-home-x": `${layout.homeX}px`,
        "--swole-home-y": `${layout.homeY}px`,
        "--swole-home-scale": layout.homeScale,
        "--swole-catch-anchor-x": `${layout.catchAnchorX}px`,
        "--swole-catch-anchor-y": `${layout.catchAnchorY}px`,
        "--swole-screen-scale": layout.screenScale,
        "--swole-sweep-left-x": `${layout.sweepLeftX}px`,
        "--swole-sweep-left-y": `${layout.sweepLeftY}px`,
        "--swole-sweep-right-x": `${layout.sweepRightX}px`,
        "--swole-sweep-right-y": `${layout.sweepRightY}px`,
        "--swole-throw-x": `${layout.throwX}px`,
        "--swole-throw-y": `${layout.throwY}px`,
        "--bearcat-frame-scale": BEARY_STAGE_VISUALS.swole.frameScale,
      } as CSSProperties}
      onAnimationEnd={onAnimationEnd}
      key={`screen-${mode}-${phaseToken}`}
    >
      <span className="swole-screen-scene__art">
        {poseWindows.map(({ pose, startPercent, endPercent }, index) => {
          const asset = SWOLE_POSE_ASSETS[pose];
          return (
            <Image
              className={`swole-screen-scene__frame swole-screen-scene__pose swole-screen-scene__pose--${pose}`}
              data-swole-pose={pose}
              src={asset.src}
              width={asset.width}
              height={asset.height}
              style={{
                "--swole-pose-delay": `${sceneDuration * startPercent / 100}ms`,
                "--swole-pose-duration": `${sceneDuration * (endPercent - startPercent) / 100}ms`,
                "--swole-pose-scale": asset.visualScale,
              } as CSSProperties}
              alt=""
              aria-hidden="true"
              draggable="false"
              priority
              unoptimized
              key={`${mode}-${pose}-${index}`}
            />
          );
        })}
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
  const spritePreloads = useRef<HTMLImageElement[]>([]);
  const [swoleLayout, setSwoleLayout] = useState<SwoleScreenLayout | null>(null);
  const portalReady = useSyncExternalStore(subscribeToClient, () => true, () => false);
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
  const showSwoleScreen = motionEnabled && (isSwoleArrival || isSwoleAction);
  const progressValue = shownStage === "swole"
    ? thresholds.swole
    : Math.min(progress.goal, Math.max(progress.start, visualTotal));

  useEffect(() => {
    if (spritePreloads.current.length > 0) return;

    spritePreloads.current = Object.values(SWOLE_POSE_ASSETS)
      .map(({ src }) => {
        const sprite = new window.Image();
        sprite.src = src;
        return sprite;
      });
  }, []);

  useLayoutEffect(() => {
    const stageNode = stageRef.current;
    if (!showSwoleScreen || !stageNode) {
      setSwoleLayout((current) => current === null ? current : null);
      return;
    }

    const updateLayout = () => {
      const stageRect = stageNode.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const swoleVisual = BEARY_STAGE_VISUALS.swole;
      const homeScale = stageGrowth("swole", presentation.cycleTargetTotal, thresholds);
      const homeX = stageRect.left + stageRect.width / 2 + swoleVisual.sceneOffsetX;
      const homeY = stageRect.bottom;
      const screenScale = clamp(
        Math.min(viewportWidth / 400, viewportHeight / 230),
        1.75,
        3.4,
      );
      const catchMouthX = viewportWidth * 0.5;
      const catchMouthY = viewportHeight * (viewportWidth < 600 ? 0.28 : 0.25);
      const catchAnchorX = catchMouthX - swoleVisual.mouthOffsetX * screenScale;
      const catchAnchorY = catchMouthY + swoleVisual.mouthDistanceFromBottom * screenScale;
      const expandedTargets = isSwoleAction
        ? presentation.activeTargets.flatMap(({ id, delta }) =>
          Array.from({ length: Math.min(Math.max(0, delta), 6) }, () => id),
        ).slice(0, 6)
        : [];
      const targetIds: Array<number | null> = expandedTargets.length > 0
        ? expandedTargets
        : isSwoleAction
          ? Array.from({ length: Math.min(Math.max(1, presentation.feedCount), 6) }, () => null)
          : [];
      const boardNode = document.querySelector<HTMLElement>(".scoreboard");
      const boardRect = boardNode?.getBoundingClientRect();
      const targets = targetIds.map((classroomId, index) => {
        const targetNode = classroomId === null
          ? null
          : document.querySelector<HTMLElement>(
            `[data-classroom-id="${classroomId}"] [data-star-target]`,
          );
        const targetRect = targetNode?.getBoundingClientRect();
        const fallbackX = boardRect
          ? boardRect.left + boardRect.width * (0.18 + (index % 4) * 0.2)
          : viewportWidth * (0.2 + (index % 4) * 0.2);
        const fallbackY = boardRect
          ? boardRect.top + boardRect.height * 0.78
          : viewportHeight * 0.76;
        const targetX = clamp(
          targetRect ? targetRect.left + targetRect.width / 2 : fallbackX,
          34,
          viewportWidth - 34,
        );
        const targetY = clamp(
          targetRect ? targetRect.top + targetRect.height / 2 : fallbackY,
          34,
          viewportHeight - 34,
        );
        return {
          id: `${presentation.phaseToken}-${classroomId ?? "board"}-${index}`,
          startX: viewportWidth * ([0.08, 0.9, 0.22, 0.76, 0.4, 0.62][index] ?? 0.5),
          startY: index % 2 === 0 ? -54 : viewportHeight * 0.06,
          catchX: catchMouthX,
          catchY: catchMouthY,
          arcX: (catchMouthX + targetX) / 2,
          arcY: (catchMouthY + targetY) / 2 - Math.min(150, viewportHeight * 0.18),
          targetX,
          targetY,
          delay: 0,
        };
      });
      const targetCenterX = targets.length > 0
        ? targets.reduce((sum, target) => sum + target.targetX, 0) / targets.length
        : viewportWidth * 0.68;

      setSwoleLayout({
        homeX,
        homeY,
        homeScale,
        catchAnchorX,
        catchAnchorY,
        catchMouthX,
        catchMouthY,
        screenScale,
        sweepLeftX: viewportWidth * 0.12,
        sweepLeftY: viewportHeight * 0.88,
        sweepRightX: viewportWidth * 0.88,
        sweepRightY: viewportHeight * 0.7,
        throwX: clamp(targetCenterX, viewportWidth * 0.18, viewportWidth * 0.82),
        throwY: viewportHeight * 0.78,
        paths: targets,
      });
    };

    updateLayout();
    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(updateLayout);
    resizeObserver?.observe(stageNode);
    const boardNode = document.querySelector<HTMLElement>(".scoreboard");
    if (boardNode) resizeObserver?.observe(boardNode);
    window.addEventListener("resize", updateLayout);
    document.addEventListener("fullscreenchange", updateLayout);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateLayout);
      document.removeEventListener("fullscreenchange", updateLayout);
    };
  }, [
    isSwoleArrival,
    isSwoleAction,
    presentation.activeTargets,
    presentation.cycleTargetTotal,
    presentation.feedCount,
    presentation.phaseToken,
    showSwoleScreen,
    thresholds,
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
    } else if (event.animationName === "bearyStageArrive" || event.animationName === "swoleScreenPowerUp") {
      onFanfareAnimationEnd(presentation.phaseToken);
    } else if (event.animationName === "swoleScreenRoam") {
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
          {presentation.phase === "fanfare" && incomingStage && !isSwoleArrival ? (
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

        {presentation.phase === "fanfare" && incomingStageLabel && !isSwoleArrival ? (
          <span className="beary-stage-fanfare" key={`fanfare-${presentation.phaseToken}`}>
            <span className="beary-stage-fanfare__rays" />
            <span className="beary-stage-fanfare__bits">
              <i>★</i><i>◆</i><i>●</i><i>★</i><i>◆</i><i>●</i><i>★</i><i>◆</i>
            </span>
            <strong>{isSwoleArrival ? "MAX POWER!" : incomingStageLabel}</strong>
          </span>
        ) : null}

      </div>

      {portalReady && showSwoleScreen && swoleLayout ? createPortal(
        <div
          className={`swole-screen-scene swole-screen-scene--${isSwoleArrival ? "arrival" : "action"} ${motionEnabled ? "motion-on" : "motion-off"}`}
          data-swole-screen-mode={isSwoleArrival ? "arrival" : "action"}
          data-swole-screen-token={presentation.phaseToken}
          aria-hidden="true"
        >
          <span className="swole-screen-scene__backdrop" />
          <span className="swole-screen-scene__rays" />
          <span className="swole-screen-scene__shockwaves"><i /><i /><i /></span>
          <span className="swole-screen-scene__bolts">
            <i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i><i>ϟ</i>
          </span>
          <SwoleScreenFigure
            mode={isSwoleArrival ? "arrival" : "action"}
            phaseToken={presentation.phaseToken}
            layout={swoleLayout}
            onAnimationEnd={handleFigureAnimation}
          />
          {isSwoleArrival ? (
            <strong className="swole-screen-scene__title">Swole Beary unlocked!</strong>
          ) : null}
          {isSwoleAction && swoleLayout.paths.length > 0 ? (
            <div className="swole-star-flight">
              {swoleLayout.paths.map((path) => (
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
        </div>,
        document.body,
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
