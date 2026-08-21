import type { BearyThresholds } from "./beary-thresholds";
import {
  BEARY_STAGE_LABELS,
  bearyStageFor,
  bearyStagesBetween,
  type BearyStage,
} from "./beary-stages";

export type BearyAwardTarget = {
  id: number;
  delta: number;
};

export type BearyAnimationPhase =
  | "uninitialized"
  | "idle"
  | "feeding"
  | "fanfare"
  | "swole-action";

export type BearyAnimationState = {
  initialized: boolean;
  phase: BearyAnimationPhase;
  shownStage: BearyStage;
  incomingStage: BearyStage | null;
  completedTotal: number;
  cycleTargetTotal: number;
  latestTotal: number;
  feedCount: number;
  remainingStages: BearyStage[];
  activeTargets: BearyAwardTarget[];
  pendingTargets: BearyAwardTarget[];
  phaseToken: number;
  thresholdsKey: string;
  announcement: string;
};

export type BearyAnimationAction =
  | {
    type: "SYNC";
    total: number;
    thresholds: BearyThresholds;
    animate: boolean;
    targets?: BearyAwardTarget[];
  }
  | { type: "FEED_FINISHED"; phaseToken: number; thresholds: BearyThresholds }
  | { type: "FANFARE_FINISHED"; phaseToken: number; thresholds: BearyThresholds }
  | { type: "SWOLE_ACTION_FINISHED"; phaseToken: number; thresholds: BearyThresholds }
  | { type: "SNAP"; total: number; thresholds: BearyThresholds };

function safeTotal(total: number) {
  return Math.max(0, Math.floor(total));
}

export function bearyThresholdsKey(thresholds: BearyThresholds) {
  return [
    thresholds.toddler,
    thresholds.kid,
    thresholds.teen,
    thresholds.adult,
    thresholds.swole,
  ].join(":");
}

function normalizeTargets(targets: BearyAwardTarget[] = []) {
  const totals = new Map<number, number>();
  targets.forEach(({ id, delta }) => {
    const safeDelta = Math.max(0, Math.floor(delta));
    if (Number.isSafeInteger(id) && safeDelta > 0) {
      totals.set(id, (totals.get(id) ?? 0) + safeDelta);
    }
  });
  return [...totals].map(([id, delta]) => ({ id, delta }));
}

function mergeTargets(left: BearyAwardTarget[], right: BearyAwardTarget[] = []) {
  return normalizeTargets([...left, ...right]);
}

function snappedState(
  previous: BearyAnimationState,
  total: number,
  thresholds: BearyThresholds,
): BearyAnimationState {
  const normalizedTotal = safeTotal(total);
  return {
    initialized: true,
    phase: "idle",
    shownStage: bearyStageFor(normalizedTotal, thresholds),
    incomingStage: null,
    completedTotal: normalizedTotal,
    cycleTargetTotal: normalizedTotal,
    latestTotal: normalizedTotal,
    feedCount: 0,
    remainingStages: [],
    activeTargets: [],
    pendingTargets: [],
    phaseToken: previous.phaseToken + 1,
    thresholdsKey: bearyThresholdsKey(thresholds),
    announcement: "",
  };
}

export function createBearyAnimationState(
  total: number,
  thresholds: BearyThresholds,
): BearyAnimationState {
  const normalizedTotal = safeTotal(total);
  return {
    initialized: false,
    phase: "uninitialized",
    shownStage: bearyStageFor(normalizedTotal, thresholds),
    incomingStage: null,
    completedTotal: normalizedTotal,
    cycleTargetTotal: normalizedTotal,
    latestTotal: normalizedTotal,
    feedCount: 0,
    remainingStages: [],
    activeTargets: [],
    pendingTargets: [],
    phaseToken: 0,
    thresholdsKey: bearyThresholdsKey(thresholds),
    announcement: "",
  };
}

function startCycle(
  state: BearyAnimationState,
  targetTotal: number,
  thresholds: BearyThresholds,
  targets: BearyAwardTarget[],
): BearyAnimationState {
  const normalizedTarget = safeTotal(targetTotal);
  if (normalizedTarget <= state.completedTotal) {
    return { ...state, phase: "idle", latestTotal: normalizedTarget };
  }

  const targetStage = bearyStageFor(normalizedTarget, thresholds);
  const isActiveSwole = state.shownStage === "swole" && targetStage === "swole";
  return {
    ...state,
    phase: isActiveSwole ? "swole-action" : "feeding",
    incomingStage: null,
    cycleTargetTotal: normalizedTarget,
    latestTotal: Math.max(state.latestTotal, normalizedTarget),
    feedCount: Math.min(12, normalizedTarget - state.completedTotal),
    remainingStages: bearyStagesBetween(state.shownStage, targetStage),
    activeTargets: normalizeTargets(targets),
    pendingTargets: [],
    phaseToken: state.phaseToken + 1,
    announcement: "",
  };
}

function commitCycle(
  state: BearyAnimationState,
  thresholds: BearyThresholds,
): BearyAnimationState {
  const committed: BearyAnimationState = {
    ...state,
    phase: "idle",
    incomingStage: null,
    completedTotal: state.cycleTargetTotal,
    feedCount: 0,
    remainingStages: [],
    activeTargets: [],
    phaseToken: state.phaseToken + 1,
  };
  if (state.latestTotal > committed.completedTotal) {
    return {
      ...startCycle(committed, state.latestTotal, thresholds, state.pendingTargets),
      announcement: committed.announcement,
    };
  }
  return { ...committed, pendingTargets: [] };
}

export function reduceBearyAnimation(
  state: BearyAnimationState,
  action: BearyAnimationAction,
): BearyAnimationState {
  if (action.type === "SNAP") return snappedState(state, action.total, action.thresholds);

  if (action.type === "SYNC") {
    const normalizedTotal = safeTotal(action.total);
    const nextThresholdsKey = bearyThresholdsKey(action.thresholds);
    if (
      !state.initialized ||
      !action.animate ||
      nextThresholdsKey !== state.thresholdsKey ||
      normalizedTotal < state.latestTotal
    ) {
      return snappedState(state, normalizedTotal, action.thresholds);
    }
    if (normalizedTotal === state.latestTotal) return state;

    if (state.phase !== "idle") {
      return {
        ...state,
        latestTotal: normalizedTotal,
        pendingTargets: mergeTargets(state.pendingTargets, action.targets),
      };
    }
    return startCycle(state, normalizedTotal, action.thresholds, action.targets ?? []);
  }

  if (action.phaseToken !== state.phaseToken) return state;

  if (action.type === "FEED_FINISHED") {
    if (state.phase !== "feeding") return state;
    const [incomingStage, ...remainingStages] = state.remainingStages;
    if (!incomingStage) return commitCycle(state, action.thresholds);
    return {
      ...state,
      phase: "fanfare",
      incomingStage,
      remainingStages,
      feedCount: 0,
      activeTargets: [],
      phaseToken: state.phaseToken + 1,
      announcement: "",
    };
  }

  if (action.type === "FANFARE_FINISHED") {
    if (state.phase !== "fanfare" || !state.incomingStage) return state;
    const arrivedStage = state.incomingStage;
    const [nextStage, ...remainingStages] = state.remainingStages;
    if (nextStage) {
      return {
        ...state,
        shownStage: arrivedStage,
        incomingStage: nextStage,
        remainingStages,
        phaseToken: state.phaseToken + 1,
        announcement: `Beary grew into ${BEARY_STAGE_LABELS[arrivedStage]}.`,
      };
    }
    return commitCycle({
      ...state,
      shownStage: arrivedStage,
      incomingStage: null,
      announcement: `Beary grew into ${BEARY_STAGE_LABELS[arrivedStage]}.`,
    }, action.thresholds);
  }

  if (action.type === "SWOLE_ACTION_FINISHED") {
    return state.phase === "swole-action"
      ? commitCycle(state, action.thresholds)
      : state;
  }

  return state;
}
