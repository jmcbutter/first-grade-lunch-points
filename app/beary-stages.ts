import {
  DEFAULT_BEARY_THRESHOLDS,
  type BearyThresholds,
} from "./beary-thresholds";

export type BearyStage = "baby" | "toddler" | "kid" | "teen" | "adult" | "swole";

export const BEARY_STAGE_LABELS: Record<BearyStage, string> = {
  baby: "Baby Beary",
  toddler: "Toddler Beary",
  kid: "Kid Beary",
  teen: "Cool Teen Beary",
  adult: "Office Adult Beary",
  swole: "Swole Beary",
};

const stageOrder: BearyStage[] = ["baby", "toddler", "kid", "teen", "adult", "swole"];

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

export function bearyStageProgress(total: number, thresholds: BearyThresholds) {
  const safeTotal = Math.max(0, Math.floor(total));
  const stage = bearyStageFor(safeTotal, thresholds);
  const index = stageOrder.indexOf(stage);
  const starts = [0, thresholds.toddler, thresholds.kid, thresholds.teen, thresholds.adult, thresholds.swole];
  const goals = [thresholds.toddler, thresholds.kid, thresholds.teen, thresholds.adult, thresholds.swole, thresholds.swole];
  const start = starts[index];
  const goal = goals[index];
  const fillRatio = stage === "swole"
    ? 1
    : Math.min(1, Math.max(0, (safeTotal - start) / Math.max(1, goal - start)));

  return {
    stage,
    start,
    goal,
    fillRatio,
    nextStage: stageOrder[index + 1] ?? null,
    starsToNext: stage === "swole" ? 0 : Math.max(0, goal - safeTotal),
  };
}
