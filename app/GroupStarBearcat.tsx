"use client";

import Image from "next/image";
import type { AnimationEvent, CSSProperties } from "react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { BearyAnimationState } from "./beary-animation";
import type { BearyThresholds } from "./beary-thresholds";
import {
  BEARY_STAGE_LABELS,
  bearyStageProgressFor,
  bearyStageVisual,
  type BearyStage,
} from "./beary-stages";
import {
  POSE_FIGURE_HEIGHT,
  poseRegistrationPercent,
  SWOLE_POSE_SCENE_MS,
  swoleBeary,
  swoleBearyMotion,
  type SwoleBearyMotion,
  swoleSpriteSources,
  type SwoleBearyName,
  type SwoleScreenMode,
} from "./swole-poses";

type GroupStarBearcatProps = {
  progressTotal: number;
  todayTotal: number;
  thresholds: BearyThresholds;
  presentation: BearyAnimationState;
  swoleBearyName: SwoleBearyName;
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

type SwoleMotionPoint = {
  x: number;
  y: number;
  scaleOffset: number;
  rotate: number;
};

/** Where the 52% keyframe sits, and how Beary is shaped when he gets there. */
type SwoleMidFlight = SwoleMotionPoint;

type SwoleScreenLayout = {
  homeX: number;
  homeY: number;
  homeScale: number;
  catchAnchorX: number;
  catchAnchorY: number;
  catchMouthX: number;
  catchMouthY: number;
  screenScale: number;
  steps: SwoleMotionPoint[];
  midFlight: SwoleMidFlight;
  throwX: number;
  throwY: number;
  paths: ThrowPath[];
};

const BEARY_IMAGE_DIMENSIONS: Record<Exclude<BearyStage, "swole">, {
  closed: { width: number; height: number };
  open: { width: number; height: number };
}> = {
  baby: { closed: { width: 1199, height: 1312 }, open: { width: 1201, height: 1310 } },
  toddler: { closed: { width: 1203, height: 1308 }, open: { width: 1205, height: 1306 } },
  kid: { closed: { width: 1208, height: 1302 }, open: { width: 1210, height: 1300 } },
  teen: { closed: { width: 1024, height: 1536 }, open: { width: 1024, height: 1536 } },
  adult: { closed: { width: 1024, height: 1536 }, open: { width: 1024, height: 1536 } },
};

const subscribeToClient = () => () => undefined;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

/** How far the 52% keyframe sits between the 45% swallow and the 58% throw. */
const MID_FLIGHT_FRACTION = (52 - 45) / (58 - 45);

function lerp(from: number, to: number, fraction: number) {
  return from + (to - from) * fraction;
}

/**
 * A costume that stages something of its own between the swallow and the throw
 * says where it goes; one that does not simply carries on in a straight line,
 * so its 52% keyframe lands exactly where the old two-keyframe glide put it.
 */
function midFlightPoint({
  motion,
  viewportWidth,
  viewportHeight,
  screenScale,
  catchAnchorX,
  catchAnchorY,
  throwX,
  throwY,
}: {
  motion: SwoleBearyMotion;
  viewportWidth: number;
  viewportHeight: number;
  screenScale: number;
  catchAnchorX: number;
  catchAnchorY: number;
  throwX: number;
  throwY: number;
}): SwoleMidFlight {
  const staged = motion.midFlight;
  if (staged) {
    const height = POSE_FIGURE_HEIGHT * (screenScale + staged.scaleOffset);
    return {
      x: clamp(viewportWidth * staged.x, 40, viewportWidth - 40),
      // Keep the head overhanging at worst, never gone.
      y: clamp(viewportHeight * staged.y, height - viewportHeight * 0.12, viewportHeight - 20),
      scaleOffset: staged.scaleOffset,
      rotate: staged.rotate,
    };
  }

  const settledY = catchAnchorY + motion.settle.dropPx;
  return {
    x: lerp(catchAnchorX, throwX, MID_FLIGHT_FRACTION),
    y: lerp(settledY, throwY, MID_FLIGHT_FRACTION),
    scaleOffset: lerp(motion.settle.scaleOffset, motion.release.scaleOffset, MID_FLIGHT_FRACTION),
    rotate: lerp(motion.settle.rotate, motion.release.rotate, MID_FLIGHT_FRACTION),
  };
}

function stageGrowth(
  stage: BearyStage,
  total: number,
  thresholds: BearyThresholds,
  swoleBearyName: SwoleBearyName,
) {
  const progress = bearyStageProgressFor(stage, total, thresholds);
  const visual = bearyStageVisual(stage, swoleBearyName);
  return visual.growthStart + (visual.growthEnd - visual.growthStart) * progress.fillRatio;
}

function figureStyle(
  stage: BearyStage,
  total: number,
  thresholds: BearyThresholds,
  swoleBearyName: SwoleBearyName,
) {
  const visual = bearyStageVisual(stage, swoleBearyName);
  return {
    "--bearcat-figure-growth": stageGrowth(stage, total, thresholds, swoleBearyName),
    "--bearcat-frame-scale": visual.frameScale,
    "--bearcat-figure-x": `${visual.sceneOffsetX}px`,
  } as CSSProperties;
}

// Only Swole is recostumable, so every other stage keeps its `/beary-<stage>-*` pair.
function bearyFrames(stage: BearyStage, swoleBearyName: SwoleBearyName) {
  if (stage === "swole") return swoleBeary(swoleBearyName).stageFrames;
  const dimensions = BEARY_IMAGE_DIMENSIONS[stage];
  return {
    closed: { src: `/beary-${stage}-closed.png`, ...dimensions.closed },
    open: { src: `/beary-${stage}-open.png`, ...dimensions.open },
  };
}

function BearyFigure({
  stage,
  total,
  thresholds,
  swoleBearyName,
  variant,
  phaseToken,
  onAnimationEnd,
}: {
  stage: BearyStage;
  total: number;
  thresholds: BearyThresholds;
  swoleBearyName: SwoleBearyName;
  variant: "shown" | "incoming";
  phaseToken: number;
  onAnimationEnd?: (event: AnimationEvent<HTMLSpanElement>) => void;
}) {
  const frames = bearyFrames(stage, swoleBearyName);
  return (
    <span
      className={`group-star-bearcat__figure group-star-bearcat__figure--${variant}`}
      style={figureStyle(stage, total, thresholds, swoleBearyName)}
      key={`${variant}-${stage}-${swoleBearyName}-${phaseToken}`}
    >
      <span className="group-star-bearcat__art" onAnimationEnd={onAnimationEnd}>
        <Image
          className="group-star-bearcat__frame group-star-bearcat__frame--closed"
          src={frames.closed.src}
          width={frames.closed.width}
          height={frames.closed.height}
          alt=""
          draggable="false"
          priority
          unoptimized
        />
        <Image
          className="group-star-bearcat__frame group-star-bearcat__frame--open"
          src={frames.open.src}
          width={frames.open.width}
          height={frames.open.height}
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
  swoleBearyName,
  phaseToken,
  layout,
  onAnimationEnd,
}: {
  mode: SwoleScreenMode;
  swoleBearyName: SwoleBearyName;
  phaseToken: number;
  layout: SwoleScreenLayout;
  onAnimationEnd: (event: AnimationEvent<HTMLSpanElement>) => void;
}) {
  const beary = swoleBeary(swoleBearyName);
  const sceneDuration = SWOLE_POSE_SCENE_MS[mode];
  const poseWindows = beary.timelines[mode];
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
        ...Object.fromEntries(layout.steps.flatMap((step, index) => [
          [`--swole-step-${index + 1}-x`, `${step.x}px`],
          [`--swole-step-${index + 1}-y`, `${step.y}px`],
          [`--swole-step-${index + 1}-scale`, step.scaleOffset],
          [`--swole-step-${index + 1}-rotate`, `${step.rotate}deg`],
        ])),
        "--swole-mid-x": `${layout.midFlight.x}px`,
        "--swole-mid-y": `${layout.midFlight.y}px`,
        "--swole-mid-scale": layout.midFlight.scaleOffset,
        "--swole-mid-rotate": `${layout.midFlight.rotate}deg`,
        "--swole-settle-drop": `${beary.motion.settle.dropPx}px`,
        "--swole-settle-scale": beary.motion.settle.scaleOffset,
        "--swole-settle-rotate": `${beary.motion.settle.rotate}deg`,
        "--swole-release-scale": beary.motion.release.scaleOffset,
        "--swole-release-rotate": `${beary.motion.release.rotate}deg`,
        "--swole-arrival-hop-1": `${beary.motion.arrivalHopPx[0]}px`,
        "--swole-arrival-hop-2": `${beary.motion.arrivalHopPx[1]}px`,
        "--swole-throw-x": `${layout.throwX}px`,
        "--swole-throw-y": `${layout.throwY}px`,
        "--bearcat-frame-scale": beary.visuals.frameScale,
      } as CSSProperties}
      onAnimationEnd={onAnimationEnd}
      key={`screen-${mode}-${swoleBearyName}-${phaseToken}`}
    >
      <span className="swole-screen-scene__art">
        {poseWindows.map(({ pose, startPercent, endPercent }, index) => {
          const asset = beary.poses[pose];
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
                "--swole-pose-x": `${poseRegistrationPercent(asset)}%`,
              } as CSSProperties}
              alt=""
              aria-hidden="true"
              draggable="false"
              priority
              unoptimized
              key={`${mode}-${swoleBearyName}-${pose}-${index}`}
            />
          );
        })}
      </span>
    </span>
  );
}

export function GroupStarBearcat({
  progressTotal,
  todayTotal,
  thresholds,
  presentation,
  swoleBearyName,
  motionEnabled,
  onFeedAnimationEnd,
  onFanfareAnimationEnd,
  onSwoleActionAnimationEnd,
}: GroupStarBearcatProps) {
  const safeProgressTotal = Math.max(0, Math.floor(progressTotal));
  const safeTodayTotal = Math.max(0, Math.floor(todayTotal));
  const stageRef = useRef<HTMLDivElement>(null);
  const spritePreloads = useRef<HTMLImageElement[]>([]);
  const [swoleLayout, setSwoleLayout] = useState<SwoleScreenLayout | null>(null);
  const portalReady = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const shownStage = presentation.shownStage;
  const incomingStage = presentation.incomingStage;
  const visualTotal = presentation.phase === "idle"
    ? safeProgressTotal
    : presentation.cycleTargetTotal;
  const shownFigureTotal = presentation.phase === "feeding"
    ? presentation.completedTotal
    : visualTotal;
  const progress = bearyStageProgressFor(shownStage, visualTotal, thresholds);
  const shownVisual = bearyStageVisual(shownStage, swoleBearyName);
  const growth = stageGrowth(shownStage, shownFigureTotal, thresholds, swoleBearyName);
  const mouthX = shownVisual.mouthOffsetX * growth;
  const mouthY = 280 - shownVisual.mouthDistanceFromBottom * growth;
  const nextStageLabel = progress.nextStage ? BEARY_STAGE_LABELS[progress.nextStage] : null;
  const stageLabel = BEARY_STAGE_LABELS[shownStage];
  const incomingStageLabel = incomingStage ? BEARY_STAGE_LABELS[incomingStage] : null;
  const visibleDrops = presentation.phase === "feeding" ? presentation.feedCount : 0;
  const isSwoleArrival = presentation.phase === "fanfare" && incomingStage === "swole";
  const isSwoleAction = presentation.phase === "swole-action";
  const showSwoleScreen = motionEnabled && (isSwoleArrival || isSwoleAction);
  useEffect(() => {
    spritePreloads.current = swoleSpriteSources(swoleBearyName)
      .map((src) => {
        const sprite = new window.Image();
        sprite.src = src;
        return sprite;
      });
  }, [swoleBearyName]);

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
      const swoleVisual = bearyStageVisual("swole", swoleBearyName);
      const homeScale = stageGrowth(
        "swole",
        presentation.cycleTargetTotal,
        thresholds,
        swoleBearyName,
      );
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
        // Each costume's flight path is stated as viewport fractions, so the
        // same story plays on a phone and on a cafeteria projector.
        steps: swoleBearyMotion(swoleBearyName).roam.map((step) => ({
          x: clamp(viewportWidth * step.x, 40, viewportWidth - 40),
          y: clamp(viewportHeight * step.y, 80, viewportHeight - 20),
          scaleOffset: step.scaleOffset,
          rotate: step.rotate,
        })),
        midFlight: midFlightPoint({
          motion: swoleBearyMotion(swoleBearyName),
          viewportWidth,
          viewportHeight,
          screenScale,
          catchAnchorX,
          catchAnchorY,
          throwX: clamp(targetCenterX, viewportWidth * 0.18, viewportWidth * 0.82),
          throwY: viewportHeight * 0.78,
        }),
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
    swoleBearyName,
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
    ? `Beary is growing from ${stageLabel} into ${incomingStageLabel} after eating ${safeTodayTotal} stars today.`
    : isSwoleAction
      ? `Swole Beary is catching and throwing ${presentation.feedCount} new ${presentation.feedCount === 1 ? "star" : "stars"} to the classroom columns.`
      : presentation.phase === "feeding"
        ? `${stageLabel} is eating new stars and will have eaten ${safeTodayTotal} stars today after this snack.`
      : nextStageLabel
        ? `${stageLabel} has eaten ${safeTodayTotal} stars today. ${progress.starsToNext} more ${progress.starsToNext === 1 ? "star" : "stars"} to become ${nextStageLabel}.`
        : `${stageLabel} has eaten ${safeTodayTotal} stars today and reached the biggest stage.`;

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
      data-swole-beary={swoleBearyName}
      data-beary-phase={presentation.phase}
      data-beary-token={presentation.phaseToken}
      data-beary-incoming-stage={incomingStage ?? undefined}
      style={{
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
            total={shownFigureTotal}
            thresholds={thresholds}
            swoleBearyName={swoleBearyName}
            variant="shown"
            phaseToken={presentation.phaseToken}
            onAnimationEnd={handleFigureAnimation}
          />
          {presentation.phase === "fanfare" && incomingStage && !isSwoleArrival ? (
            <BearyFigure
              stage={incomingStage}
              total={presentation.cycleTargetTotal}
              thresholds={thresholds}
              swoleBearyName={swoleBearyName}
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

        {presentation.phase === "fanfare" && incomingStage && !isSwoleArrival ? (
          <span className="beary-stage-fanfare" key={`fanfare-${presentation.phaseToken}`}>
            <span className="beary-stage-fanfare__rays" />
            <span className="beary-stage-fanfare__bits">
              <i>★</i><i>◆</i><i>●</i><i>★</i><i>◆</i><i>●</i><i>★</i><i>◆</i>
            </span>
          </span>
        ) : null}

      </div>

      {portalReady && showSwoleScreen && swoleLayout ? createPortal(
        <div
          className={`swole-screen-scene swole-screen-scene--${isSwoleArrival ? "arrival" : "action"} ${motionEnabled ? "motion-on" : "motion-off"}`}
          data-swole-screen-mode={isSwoleArrival ? "arrival" : "action"}
          data-swole-beary={swoleBearyName}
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
            swoleBearyName={swoleBearyName}
            phaseToken={presentation.phaseToken}
            layout={swoleLayout}
            onAnimationEnd={handleFigureAnimation}
          />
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

      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {presentation.announcement}
      </span>
    </div>
  );
}
