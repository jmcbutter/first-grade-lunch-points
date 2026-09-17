import {
  DEFAULT_BEARY_THRESHOLDS,
  type BearyThresholds,
} from "./beary-thresholds";
import {
  DEFAULT_SWOLE_BEARY,
  swoleBearyVisuals,
  type SwoleBearyName,
} from "./swole-poses";

export type BearyStage = "baby" | "toddler" | "kid" | "teen" | "adult" | "swole";

export const BEARY_STAGE_LABELS: Record<BearyStage, string> = {
  baby: "Baby Beary",
  toddler: "Toddler Beary",
  kid: "Kid Beary",
  teen: "Cool Teen Beary",
  adult: "Office Adult Beary",
  swole: "Swole Beary",
};

export const BEARY_STAGE_ORDER: readonly BearyStage[] = [
  "baby",
  "toddler",
  "kid",
  "teen",
  "adult",
  "swole",
];

export function isBearyStage(value: unknown): value is BearyStage {
  return typeof value === "string" && BEARY_STAGE_ORDER.includes(value as BearyStage);
}

export const BEARY_STAGE_VISUALS: Record<BearyStage, {
  growthStart: number;
  growthEnd: number;
  frameScale: number;
  mouthOffsetX: number;
  mouthDistanceFromBottom: number;
  sceneOffsetX: number;
}> = {
  baby: { growthStart: 0.48, growthEnd: 0.58, frameScale: 1.0047, mouthOffsetX: -10.8, mouthDistanceFromBottom: 117.2, sceneOffsetX: -2.2 },
  toddler: { growthStart: 0.66, growthEnd: 0.77, frameScale: 1.0353, mouthOffsetX: -4.9, mouthDistanceFromBottom: 128.3, sceneOffsetX: -7.4 },
  kid: { growthStart: 0.85, growthEnd: 0.96, frameScale: 0.9573, mouthOffsetX: -3.9, mouthDistanceFromBottom: 130.1, sceneOffsetX: -11.7 },
  teen: { growthStart: 1.05, growthEnd: 1.17, frameScale: 0.916, mouthOffsetX: -5.8, mouthDistanceFromBottom: 146.4, sceneOffsetX: -6 },
  adult: { growthStart: 1.25, growthEnd: 1.37, frameScale: 0.9393, mouthOffsetX: -4.3, mouthDistanceFromBottom: 154, sceneOffsetX: -0.8 },
  swole: { growthStart: 1.6, growthEnd: 1.6, frameScale: 1.1319, mouthOffsetX: -0.2, mouthDistanceFromBottom: 172.8, sceneOffsetX: 0.2 },
};

// At the projectile catch keyframe Swole is airborne and leaned into the jump.
// These measured screen-space offsets keep the star centered on his moving mouth.
export const SWOLE_CATCH_POSE = { mouthOffsetX: -12, mouthOffsetY: -79 } as const;

export type BearyStageVisual = (typeof BEARY_STAGE_VISUALS)[BearyStage];

/**
 * Swole is the one stage a teacher can recostume, and each Swole Beary is drawn
 * on its own canvas, so its size and mouth anchor come from the chosen Beary
 * rather than the shared stage table.
 */
export function bearyStageVisual(
  stage: BearyStage,
  swoleBeary: SwoleBearyName = DEFAULT_SWOLE_BEARY,
): BearyStageVisual {
  if (stage !== "swole") return BEARY_STAGE_VISUALS[stage];
  const visuals = swoleBearyVisuals(swoleBeary);
  return {
    growthStart: visuals.growth,
    growthEnd: visuals.growth,
    frameScale: visuals.frameScale,
    mouthOffsetX: visuals.mouthOffsetX,
    mouthDistanceFromBottom: visuals.mouthDistanceFromBottom,
    sceneOffsetX: visuals.sceneOffsetX,
  };
}

export const BEARY_SEQUENCE_TIMING = {
  dropStaggerMs: 95,
  feedingMs: 3050,
  fanfareMs: 1350,
  swoleArrivalMs: 3250,
  swoleActionMs: 4000,
} as const;

export function validBearyThresholds(value: unknown): value is BearyThresholds {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<BearyThresholds>;
  const values = [candidate.toddler, candidate.kid, candidate.teen, candidate.adult, candidate.swole];
  return values.every(
    (item) => Number.isSafeInteger(item) && Number(item) >= 1 && Number(item) <= 999,
  )
    && Number(candidate.toddler) < Number(candidate.kid)
    && Number(candidate.kid) < Number(candidate.teen)
    && Number(candidate.teen) < Number(candidate.adult)
    && Number(candidate.adult) < Number(candidate.swole);
}

export function normalizeBearyThresholds(value: unknown): BearyThresholds {
  return validBearyThresholds(value) ? value : { ...DEFAULT_BEARY_THRESHOLDS };
}

export function bearyStageFor(total: number, thresholds: BearyThresholds): BearyStage {
  const safeTotal = Math.max(0, Math.floor(total));
  if (safeTotal >= thresholds.swole) return "swole";
  if (safeTotal >= thresholds.adult) return "adult";
  if (safeTotal >= thresholds.teen) return "teen";
  if (safeTotal >= thresholds.kid) return "kid";
  if (safeTotal >= thresholds.toddler) return "toddler";
  return "baby";
}

export function bearyStageBounds(stage: BearyStage, thresholds: BearyThresholds) {
  const index = BEARY_STAGE_ORDER.indexOf(stage);
  const starts = [0, thresholds.toddler, thresholds.kid, thresholds.teen, thresholds.adult, thresholds.swole];
  const goals = [thresholds.toddler, thresholds.kid, thresholds.teen, thresholds.adult, thresholds.swole, thresholds.swole];
  return { index, start: starts[index], goal: goals[index] };
}

export function bearyStageBefore(stage: BearyStage): BearyStage {
  const index = BEARY_STAGE_ORDER.indexOf(stage);
  return BEARY_STAGE_ORDER[Math.max(0, index - 1)];
}

export function bearyStageProgressFor(
  stage: BearyStage,
  total: number,
  thresholds: BearyThresholds,
) {
  const safeTotal = Math.max(0, Math.floor(total));
  const { index, start, goal } = bearyStageBounds(stage, thresholds);
  const fillRatio = stage === "swole"
    ? 1
    : Math.min(1, Math.max(0, (safeTotal - start) / Math.max(1, goal - start)));

  return {
    stage,
    start,
    goal,
    fillRatio,
    nextStage: BEARY_STAGE_ORDER[index + 1] ?? null,
    starsToNext: stage === "swole" ? 0 : Math.max(0, goal - safeTotal),
  };
}

export function bearyStageProgress(total: number, thresholds: BearyThresholds) {
  return bearyStageProgressFor(bearyStageFor(total, thresholds), total, thresholds);
}

export function bearyStageProgressFrom(
  dayStartStage: BearyStage,
  earnedStars: number,
  thresholds: BearyThresholds,
) {
  const safeEarnedStars = Math.max(0, Math.floor(earnedStars));
  const progressTotal = bearyStageBounds(dayStartStage, thresholds).start + safeEarnedStars;
  return {
    ...bearyStageProgress(progressTotal, thresholds),
    dayStartStage,
    earnedStars: safeEarnedStars,
    progressTotal,
  };
}

export function bearyStageAfterCompletedDay(
  dayStartStage: BearyStage,
  earnedStars: number,
  thresholds: BearyThresholds,
  dailyDropLimit: number,
) {
  const progress = bearyStageProgressFrom(dayStartStage, earnedStars, thresholds);
  return dailyDropLimit > 0 && progress.earnedStars < dailyDropLimit
    ? bearyStageBefore(progress.stage)
    : progress.stage;
}

export function bearyStagesBetween(from: BearyStage, to: BearyStage) {
  const fromIndex = BEARY_STAGE_ORDER.indexOf(from);
  const toIndex = BEARY_STAGE_ORDER.indexOf(to);
  return toIndex > fromIndex
    ? BEARY_STAGE_ORDER.slice(fromIndex + 1, toIndex + 1)
    : [];
}

export function bearySequenceDuration(from: BearyStage, to: BearyStage) {
  if (from === "swole" && to === "swole") return BEARY_SEQUENCE_TIMING.swoleActionMs;
  return BEARY_SEQUENCE_TIMING.feedingMs + bearyStagesBetween(from, to).reduce(
    (duration, stage) => duration + (
      stage === "swole"
        ? BEARY_SEQUENCE_TIMING.swoleArrivalMs
        : BEARY_SEQUENCE_TIMING.fanfareMs
    ),
    0,
  );
}
