"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  fallbackClasses,
  type LeaderboardPayload,
  type LunchClass,
  type Timeframe,
} from "./lunch-stars-types";
import {
  LUNCH_STARS_CHANNEL,
  LUNCH_STARS_STORAGE_KEY,
} from "./lunch-stars-live";
import { ClassroomAvatar } from "./ClassroomAvatar";
import { GroupStarBearcat } from "./GroupStarBearcat";
import { DEFAULT_SWOLE_BEARY, normalizeSwoleBeary } from "./swole-poses";
import { STAR_TOWER_MIN_HEIGHT, StarTower } from "./StarTower";
import {
  DEFAULT_BEARY_DAILY_DROP_LIMIT,
  DEFAULT_BEARY_THRESHOLDS,
  validBearyDailyDropLimit,
} from "./beary-thresholds";
import {
  BEARY_STAGE_LABELS,
  BEARY_SEQUENCE_TIMING,
  bearySequenceDuration,
  bearyStageFor,
  bearyStageProgressFor,
  bearyStageProgressFrom,
  isBearyStage,
  normalizeBearyThresholds,
} from "./beary-stages";
import {
  createBearyAnimationState,
  reduceBearyAnimation,
  type BearyAnimationState,
} from "./beary-animation";
import { classroomAccentColor } from "./classroom-visuals";
import { SeasonalDecor } from "./SeasonalDecor";
import {
  DEFAULT_SEASONAL_THEME,
  normalizeSeasonalTheme,
  seasonalTheme as seasonalThemeFor,
} from "./seasonal-themes";
import {
  lunchCeremonyEffectiveRevealAt,
  lunchCeremonyQuestionDelay,
} from "./lunch-end-timing";
import {
  DEFAULT_LUNCH_GROUP_ID,
  isLunchGroupId,
  LUNCH_GROUPS,
} from "./lunch-groups";
import { announceAppAuthChange, lockLunchStars } from "./app-auth";

const timeframeOptions: Array<{
  id: Timeframe;
  icon: string;
  label: string;
  pictureIcon: string;
  pictureCount: number;
}> = [
  { id: "today", icon: "☀️", label: "Current", pictureIcon: "🍽️", pictureCount: 1 },
  { id: "week", icon: "🗓️", label: "This week", pictureIcon: "🍽️", pictureCount: 5 },
];

type ScoreSnapshot = Pick<LunchClass, "today" | "week">;

type StarCelebration = {
  nonce: number;
  items: Array<{ id: number; delta: number }>;
  before: Map<number, ScoreSnapshot>;
};

type RowFallbackAnimation = {
  node: HTMLElement;
  raf: number;
  timer: number | null;
};

type LunchEndCeremonyState = {
  triggeredAt: string;
  phase: "question" | "winners";
  winners: LunchClass[];
};

function formattedToday() {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "America/Chicago",
  }).format(new Date());
}

function parseLeaderboard(value: unknown): LeaderboardPayload | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<LeaderboardPayload>;
  if (!Array.isArray(candidate.classes)) return null;
  const activeLunchGroupId = isLunchGroupId(candidate.activeLunchGroupId)
    ? candidate.activeLunchGroupId
    : DEFAULT_LUNCH_GROUP_ID;
  const schoolTotalToday = candidate.schoolTotalToday
    ?? candidate.classes.reduce((sum, classroom) => sum + classroom.today, 0);
  const progressCandidate = candidate.bearyProgress as Partial<LeaderboardPayload["bearyProgress"]> | undefined;
  const ceremonyCandidate = candidate.lunchCeremony as Partial<NonNullable<LeaderboardPayload["lunchCeremony"]>> | null | undefined;
  const ceremonyTimes = ceremonyCandidate
    ? [ceremonyCandidate.triggeredAt, ceremonyCandidate.revealAt, ceremonyCandidate.endsAt]
    : [];
  const lunchCeremony = ceremonyCandidate
    && ceremonyTimes.every((timestamp) => typeof timestamp === "string" && Number.isFinite(Date.parse(timestamp)))
    && Array.isArray(ceremonyCandidate.winnerClassIds)
    && ceremonyCandidate.winnerClassIds.length > 0
    && ceremonyCandidate.winnerClassIds.every((id) => Number.isSafeInteger(id) && Number(id) > 0)
    ? {
        triggeredAt: ceremonyCandidate.triggeredAt!,
        revealAt: ceremonyCandidate.revealAt!,
        endsAt: ceremonyCandidate.endsAt!,
        winnerClassIds: ceremonyCandidate.winnerClassIds.map(Number),
      }
    : null;
  return {
    classes: candidate.classes.map((classroom) => ({
      ...classroom,
      lunchGroupId: Number(classroom.lunchGroupId ?? activeLunchGroupId),
    })),
    lunchGroups: LUNCH_GROUPS.map((group) => ({ ...group })),
    activeLunchGroupId,
    updatedAt: candidate.updatedAt ?? new Date().toISOString(),
    schoolTotalToday,
    lunchCeremony,
    bearyThresholds: normalizeBearyThresholds(candidate.bearyThresholds),
    swoleBeary: normalizeSwoleBeary(candidate.swoleBeary),
    seasonalTheme: normalizeSeasonalTheme(candidate.seasonalTheme),
    bearyProgress: {
      dayStartStage: isBearyStage(progressCandidate?.dayStartStage)
        ? progressCandidate.dayStartStage
        : "baby",
      earnedStars: Number.isSafeInteger(progressCandidate?.earnedStars)
        && Number(progressCandidate?.earnedStars) >= 0
        ? Number(progressCandidate?.earnedStars)
        : schoolTotalToday,
      dailyDropLimit: validBearyDailyDropLimit(progressCandidate?.dailyDropLimit)
        ? Number(progressCandidate?.dailyDropLimit)
        : DEFAULT_BEARY_DAILY_DROP_LIMIT,
    },
  };
}

function bearyProgressTotal(payload: LeaderboardPayload) {
  return bearyStageProgressFrom(
    payload.bearyProgress.dayStartStage,
    payload.bearyProgress.earnedStars,
    payload.bearyThresholds,
  ).progressTotal;
}

function bearySidebarProgress(
  payload: LeaderboardPayload,
  presentation: BearyAnimationState,
) {
  const progressTotal = bearyProgressTotal(payload);
  const visualTotal = presentation.phase === "idle"
    ? progressTotal
    : presentation.cycleTargetTotal;
  const shownTotal = presentation.phase === "feeding"
    ? presentation.completedTotal
    : visualTotal;
  const progress = bearyStageProgressFor(
    presentation.shownStage,
    shownTotal,
    payload.bearyThresholds,
  );
  const goal = Math.max(1, progress.goal - progress.start);
  const value = presentation.shownStage === "swole"
    ? goal
    : Math.min(goal, Math.max(0, Math.floor(shownTotal) - progress.start));

  return {
    fillRatio: progress.fillRatio,
    goal,
    value,
    label: progress.nextStage
      ? `${value} of ${goal} stars toward ${BEARY_STAGE_LABELS[progress.nextStage]}`
      : `${BEARY_STAGE_LABELS[presentation.shownStage]} is at Beary’s biggest stage`,
  };
}

function metricFor(classroom: LunchClass, timeframe: Timeframe) {
  return classroom[timeframe];
}

function VerticalLeaderboard({
  classes,
  timeframe,
  celebrationDeltas,
  celebrationKey,
  registerRow,
}: {
  classes: LunchClass[];
  timeframe: Timeframe;
  celebrationDeltas: Map<number, number>;
  celebrationKey: number;
  registerRow: (id: number, node: HTMLElement | null) => void;
}) {
  const isToday = timeframe === "today";
  const periodLabel = isToday ? "since the last reset" : "this week";
  const maxScore = Math.max(...classes.map((classroom) => metricFor(classroom, timeframe)), 0);
  const ranks = new Map<number, number>();
  let denseRank = 0;
  let priorScore: number | null = null;
  classes.forEach((classroom) => {
    const score = metricFor(classroom, timeframe);
    if (score !== priorScore) denseRank += 1;
    ranks.set(classroom.id, denseRank);
    priorScore = score;
  });

  return (
    <div
      className="vertical-leaderboard"
      style={{ "--lane-count": classes.length } as React.CSSProperties}
      data-density={classes.length <= 6 ? "roomy" : classes.length <= 8 ? "medium" : "crowded"}
      role="list"
      aria-label={`${isToday ? "Current" : "This week’s"} vertical classroom star leaderboard`}
    >
      {classes.map((classroom) => {
        const score = metricFor(classroom, timeframe);
        const tiedForLead = maxScore > 0 && score === maxScore;
        const awardDelta = celebrationDeltas.get(classroom.id) ?? 0;
        const isCelebrating = awardDelta > 0;
        return (
          <article
            className={`leaderboard-lane${isCelebrating ? " is-new-star" : ""}`}
            style={{
              "--class-color": classroomAccentColor(classroom.id),
              "--tower-min-height": `${STAR_TOWER_MIN_HEIGHT}px`,
            } as React.CSSProperties}
            role="listitem"
            data-classroom-id={classroom.id}
            ref={(node) => registerRow(classroom.id, node)}
            key={classroom.id}
          >
            {tiedForLead ? (
              <span className="leaderboard-lane__rank is-leading" aria-label={`Leading ${periodLabel}`}>👑</span>
            ) : (
              <span className="sr-only">Position {ranks.get(classroom.id)}</span>
            )}
            <StarTower
              count={score}
              scaleCount={maxScore}
              awardDelta={awardDelta}
              celebrationKey={celebrationKey + classroom.id}
              label={`${score} lunchtime ${score === 1 ? "star" : "stars"} ${periodLabel}`}
            />
            <div className="leaderboard-lane__class">
              <div className={`mascot-sticker shape-${classroom.shape ?? "circle"}`} data-star-target aria-hidden="true">
                <ClassroomAvatar avatarId={classroom.avatarId} mascot={classroom.mascot} />
              </div>
              <div className="leaderboard-lane__identity">
                <h2 title={classroom.name}>{classroom.name}</h2>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function LunchEndCeremony({
  ceremony,
  motionEnabled,
  onDismiss,
}: {
  ceremony: LunchEndCeremonyState;
  motionEnabled: boolean;
  onDismiss: () => void;
}) {
  return (
    <section
      className={`lunch-end-ceremony lunch-end-ceremony--${ceremony.phase} ${motionEnabled ? "motion-on" : "motion-off"}`}
      role="status"
      aria-live="assertive"
      aria-label="End Lunch celebration"
    >
      <button className="lunch-end-ceremony__close" type="button" onClick={onDismiss}>
        Close
      </button>
      <div className="lunch-end-ceremony__burst" aria-hidden="true">
        {Array.from({ length: 18 }, (_, index) => <i key={index}>{index % 3 === 0 ? "🐾" : "★"}</i>)}
      </div>
      {ceremony.phase === "question" ? (
        <div className="lunch-end-ceremony__question">
          <span>End of Lunch</span>
          <h2>Who Are Today&apos;s Lunch Stars?</h2>
        </div>
      ) : (
        <div className="lunch-end-ceremony__reveal">
          <div className="lunch-end-ceremony__winners">
            {ceremony.winners.map((classroom, index) => (
              <article
                className="lunch-end-ceremony__winner"
                style={{
                  "--class-color": classroomAccentColor(classroom.id),
                  "--winner-delay": `${index * 180}ms`,
                } as React.CSSProperties}
                key={classroom.id}
              >
                <div className={`mascot-sticker shape-${classroom.shape ?? "circle"}`} aria-hidden="true">
                  <ClassroomAvatar avatarId={classroom.avatarId} mascot={classroom.mascot} />
                </div>
                <h2>{classroom.name}</h2>
              </article>
            ))}
          </div>
          <p>Give Them a Round of A-PAWS</p>
        </div>
      )}
    </section>
  );
}

export function LunchStarsBoard() {
  const [timeframe, setTimeframe] = useState<Timeframe>("today");
  const [payload, setPayload] = useState<LeaderboardPayload>({
    classes: fallbackClasses,
    lunchGroups: LUNCH_GROUPS.map((group) => ({ ...group })),
    activeLunchGroupId: DEFAULT_LUNCH_GROUP_ID,
    updatedAt: "",
    schoolTotalToday: fallbackClasses.reduce((sum, classroom) => sum + classroom.today, 0),
    lunchCeremony: null,
    bearyThresholds: { ...DEFAULT_BEARY_THRESHOLDS },
    swoleBeary: DEFAULT_SWOLE_BEARY,
    seasonalTheme: DEFAULT_SEASONAL_THEME,
    bearyProgress: {
      dayStartStage: "baby",
      earnedStars: 0,
      dailyDropLimit: DEFAULT_BEARY_DAILY_DROP_LIMIT,
    },
  });
  const [bearyAnimation, dispatchBearyAnimation] = useReducer(
    reduceBearyAnimation,
    undefined,
    () => createBearyAnimationState(
      fallbackClasses.reduce((sum, classroom) => sum + classroom.today, 0),
      DEFAULT_BEARY_THRESHOLDS,
    ),
  );
  const [connection, setConnection] = useState<"loading" | "live" | "demo">("loading");
  const [todayLabel, setTodayLabel] = useState(formattedToday);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const motionEnabledRef = useRef(true);
  const bearyThresholdsRef = useRef(payload.bearyThresholds);
  const bearyTotalRef = useRef(bearyProgressTotal(payload));
  const previousMetrics = useRef<Map<number, ScoreSnapshot>>(new Map());
  const activeLunchGroupIdRef = useRef<number>(DEFAULT_LUNCH_GROUP_ID);
  const refreshSequence = useRef(0);
  const celebrationTimer = useRef<number | null>(null);
  const [celebration, setCelebration] = useState<StarCelebration | null>(null);
  const [lunchEndCeremony, setLunchEndCeremony] = useState<LunchEndCeremonyState | null>(null);
  const rowNodes = useRef<Map<number, HTMLElement>>(new Map());
  const previousRowPositions = useRef<Map<number, { top: number; left: number }>>(new Map());
  const rowAnimations = useRef<Map<number, Animation>>(new Map());
  const rowFallbackAnimations = useRef<Map<number, RowFallbackAnimation>>(new Map());
  const lunchEndRevealTimer = useRef<number | null>(null);
  const lunchEndCloseTimer = useRef<number | null>(null);
  const lastLunchEndTrigger = useRef<string | null>(null);

  const clearLunchEndTimers = useCallback(() => {
    if (lunchEndRevealTimer.current !== null) window.clearTimeout(lunchEndRevealTimer.current);
    if (lunchEndCloseTimer.current !== null) window.clearTimeout(lunchEndCloseTimer.current);
    lunchEndRevealTimer.current = null;
    lunchEndCloseTimer.current = null;
  }, []);

  const dismissLunchEndCeremony = useCallback(() => {
    clearLunchEndTimers();
    setLunchEndCeremony(null);
  }, [clearLunchEndTimers]);

  const syncLunchEndCeremony = useCallback((
    ceremony: LeaderboardPayload["lunchCeremony"],
    classes: LunchClass[],
  ) => {
    if (!ceremony) return;
    const now = Date.now();
    const revealAt = Date.parse(ceremony.revealAt);
    const effectiveRevealAt = lunchCeremonyEffectiveRevealAt(
      Date.parse(ceremony.triggeredAt),
      revealAt,
    );
    const endsAt = Date.parse(ceremony.endsAt);
    if (lastLunchEndTrigger.current === ceremony.triggeredAt) {
      if (now >= effectiveRevealAt) {
        setLunchEndCeremony((current) => current?.triggeredAt === ceremony.triggeredAt
          && current.phase === "question"
          ? { ...current, phase: "winners" }
          : current);
      }
      return;
    }
    lastLunchEndTrigger.current = ceremony.triggeredAt;
    if (endsAt <= now) return;

    const winnerIds = new Set(ceremony.winnerClassIds);
    const winners = classes.filter((classroom) => winnerIds.has(classroom.id));
    if (winners.length === 0) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const showQuestion = motionEnabledRef.current && !prefersReducedMotion && effectiveRevealAt > now;

    clearLunchEndTimers();
    setLunchEndCeremony({
      triggeredAt: ceremony.triggeredAt,
      phase: showQuestion ? "question" : "winners",
      winners,
    });
    if (showQuestion) {
      const questionDelay = lunchCeremonyQuestionDelay(effectiveRevealAt, now);
      lunchEndRevealTimer.current = window.setTimeout(() => {
        setLunchEndCeremony((current) => current?.triggeredAt === ceremony.triggeredAt
          ? { ...current, phase: "winners" }
          : current);
        lunchEndRevealTimer.current = null;
      }, questionDelay);
    }
    lunchEndCloseTimer.current = window.setTimeout(() => {
      setLunchEndCeremony((current) => current?.triggeredAt === ceremony.triggeredAt ? null : current);
      lunchEndCloseTimer.current = null;
    }, endsAt - now);
  }, [clearLunchEndTimers]);

  const registerRow = useCallback((id: number, node: HTMLElement | null) => {
    if (node) rowNodes.current.set(id, node);
    else rowNodes.current.delete(id);
  }, []);

  const captureRowPositions = useCallback(() => {
    previousRowPositions.current = new Map(
      [...rowNodes.current].map(([id, node]) => {
        const rect = node.getBoundingClientRect();
        return [id, { top: rect.top, left: rect.left }];
      }),
    );
  }, []);

  const refresh = useCallback(async () => {
    const requestId = ++refreshSequence.current;
    try {
      const response = await fetch("/api/leaderboard", {
        headers: { accept: "application/json" },
        cache: "no-store",
      });
      if (response.status === 401) {
        announceAppAuthChange();
        return;
      }
      if (!response.ok) throw new Error("Leaderboard is unavailable");
      const nextPayload = parseLeaderboard(await response.json());
      if (!nextPayload) throw new Error("Leaderboard response was incomplete");
      if (requestId !== refreshSequence.current) return;

      const groupChanged = activeLunchGroupIdRef.current
        !== nextPayload.activeLunchGroupId;
      const increased = groupChanged ? [] : nextPayload.classes
        .map((classroom) => {
          const previous = previousMetrics.current.get(classroom.id);
          return previous && classroom.today > previous.today
            ? { id: classroom.id, delta: classroom.today - previous.today }
            : null;
        })
        .filter((item): item is { id: number; delta: number } => item !== null);
      const before = groupChanged
        ? new Map<number, ScoreSnapshot>()
        : new Map(previousMetrics.current);
      const hadScoreBaseline = !groupChanged && previousMetrics.current.size > 0;
      const previousSchoolTotal = [...before.values()].reduce(
        (sum, classroom) => sum + classroom.today,
        0,
      );
      const previousBearyTotal = bearyTotalRef.current;
      const nextBearyTotal = bearyProgressTotal(nextPayload);
      previousMetrics.current = new Map(
        nextPayload.classes.map((classroom) => [
          classroom.id,
          { today: classroom.today, week: classroom.week },
        ]),
      );
      if (groupChanged) {
        previousRowPositions.current.clear();
        if (celebrationTimer.current !== null) {
          window.clearTimeout(celebrationTimer.current);
          celebrationTimer.current = null;
        }
        setCelebration(null);
        dismissLunchEndCeremony();
        lastLunchEndTrigger.current = null;
      } else {
        captureRowPositions();
      }
      setPayload(nextPayload);
      syncLunchEndCeremony(nextPayload.lunchCeremony, nextPayload.classes);
      bearyThresholdsRef.current = nextPayload.bearyThresholds;
      bearyTotalRef.current = nextBearyTotal;
      activeLunchGroupIdRef.current = nextPayload.activeLunchGroupId;
      dispatchBearyAnimation(groupChanged
        ? {
            type: "SNAP",
            total: nextBearyTotal,
            thresholds: nextPayload.bearyThresholds,
          }
        : {
            type: "SYNC",
            total: nextBearyTotal,
            thresholds: nextPayload.bearyThresholds,
            animate:
              hadScoreBaseline &&
              motionEnabledRef.current &&
              document.visibilityState === "visible",
            targets: increased,
          });
      setConnection("live");
      if (increased.length > 0) {
        if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
        setCelebration({ nonce: Date.now(), items: increased, before });
        const longestLaneDrop = Math.min(
          Math.max(...increased.map((item) => item.delta)),
          12,
        );
        const bearcatSnackCount = Math.min(
          increased.reduce((sum, item) => sum + item.delta, 0),
          12,
        );
        const celebrationDuration = Math.max(
          2000 + Math.max(0, longestLaneDrop - 1) * 160,
          1450 + Math.max(0, bearcatSnackCount - 1) * 95,
          bearySequenceDuration(
            bearyStageFor(previousBearyTotal, nextPayload.bearyThresholds),
            bearyStageFor(nextBearyTotal, nextPayload.bearyThresholds),
          ) + 120,
        );
        celebrationTimer.current = window.setTimeout(() => {
          captureRowPositions();
          setCelebration(null);
          celebrationTimer.current = null;
        }, celebrationDuration);
      } else if (hadScoreBaseline && nextPayload.schoolTotalToday < previousSchoolTotal) {
        if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
        celebrationTimer.current = null;
        setCelebration(null);
      }
    } catch {
      if (requestId === refreshSequence.current) setConnection("demo");
    } finally {
      if (requestId === refreshSequence.current) setTodayLabel(formattedToday());
    }
  }, [captureRowPositions, dismissLunchEndCeremony, syncLunchEndCeremony]);

  useEffect(() => {
    const animations = rowAnimations.current;
    const fallbackAnimations = rowFallbackAnimations.current;
    queueMicrotask(() => void refresh());
    const refreshVisibleBoard = () => {
      if (document.visibilityState === "visible") {
        void refresh();
        return;
      }
      if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
      celebrationTimer.current = null;
      setCelebration(null);
      dispatchBearyAnimation({
        type: "SNAP",
        total: bearyTotalRef.current,
        thresholds: bearyThresholdsRef.current,
      });
    };
    const interval = window.setInterval(refreshVisibleBoard, 1500);
    const channel = "BroadcastChannel" in window
      ? new BroadcastChannel(LUNCH_STARS_CHANNEL)
      : null;
    const refreshFromLiveEvent = refreshVisibleBoard;
    const refreshFromStorage = (event: StorageEvent) => {
      if (event.key === LUNCH_STARS_STORAGE_KEY) refreshVisibleBoard();
    };

    channel?.addEventListener("message", refreshFromLiveEvent);
    window.addEventListener("storage", refreshFromStorage);
    document.addEventListener("visibilitychange", refreshVisibleBoard);

    return () => {
      window.clearInterval(interval);
      if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
      channel?.removeEventListener("message", refreshFromLiveEvent);
      channel?.close();
      window.removeEventListener("storage", refreshFromStorage);
      document.removeEventListener("visibilitychange", refreshVisibleBoard);
      animations.forEach((animation) => animation.cancel());
      fallbackAnimations.forEach((fallback) => {
        window.cancelAnimationFrame(fallback.raf);
        if (fallback.timer !== null) window.clearTimeout(fallback.timer);
        fallback.node.style.removeProperty("transition");
        fallback.node.style.removeProperty("transform");
        fallback.node.style.zIndex = "";
      });
    };
  }, [refresh]);

  useEffect(() => {
    const handleFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => document.removeEventListener("fullscreenchange", handleFullscreen);
  }, []);

  useEffect(() => {
    bearyThresholdsRef.current = payload.bearyThresholds;
  }, [payload.bearyThresholds]);

  useEffect(() => {
    const phaseToken = bearyAnimation.phaseToken;
    let duration = 0;
    let type: "FEED_FINISHED" | "FANFARE_FINISHED" | "SWOLE_ACTION_FINISHED" | null = null;
    if (bearyAnimation.phase === "feeding") {
      duration = BEARY_SEQUENCE_TIMING.feedingMs;
      type = "FEED_FINISHED";
    } else if (bearyAnimation.phase === "fanfare") {
      duration = bearyAnimation.incomingStage === "swole"
        ? BEARY_SEQUENCE_TIMING.swoleArrivalMs
        : BEARY_SEQUENCE_TIMING.fanfareMs;
      type = "FANFARE_FINISHED";
    } else if (bearyAnimation.phase === "swole-action") {
      duration = BEARY_SEQUENCE_TIMING.swoleActionMs;
      type = "SWOLE_ACTION_FINISHED";
    }
    if (!type) return;

    const timer = window.setTimeout(() => {
      dispatchBearyAnimation({
        type,
        phaseToken,
        thresholds: bearyThresholdsRef.current,
      });
    }, duration);
    return () => window.clearTimeout(timer);
  }, [bearyAnimation.incomingStage, bearyAnimation.phase, bearyAnimation.phaseToken]);

  useEffect(() => {
    if (motionEnabled) return;
    motionEnabledRef.current = false;
    dispatchBearyAnimation({
      type: "SNAP",
      total: bearyProgressTotal(payload),
      thresholds: payload.bearyThresholds,
    });
    rowAnimations.current.forEach((animation) => animation.cancel());
    rowFallbackAnimations.current.forEach((fallback) => {
      window.cancelAnimationFrame(fallback.raf);
      if (fallback.timer !== null) window.clearTimeout(fallback.timer);
      fallback.node.style.removeProperty("transition");
      fallback.node.style.removeProperty("transform");
      fallback.node.style.zIndex = "";
    });
    rowFallbackAnimations.current.clear();
  }, [motionEnabled, payload]);

  useEffect(() => () => clearLunchEndTimers(), [clearLunchEndTimers]);

  useEffect(() => {
    motionEnabledRef.current = motionEnabled;
  }, [motionEnabled]);

  const sortedClasses = useMemo(
    () =>
      [...payload.classes].sort(
        (left, right) =>
          (celebration?.before.get(right.id)?.[timeframe] ?? metricFor(right, timeframe)) -
            (celebration?.before.get(left.id)?.[timeframe] ?? metricFor(left, timeframe)) ||
          left.id - right.id,
      ),
    [celebration, payload.classes, timeframe],
  );

  useLayoutEffect(() => {
    const previous = previousRowPositions.current;
    if (previous.size === 0) return;

    rowNodes.current.forEach((node, id) => {
      const from = previous.get(id);
      if (!from) return;
      const to = node.getBoundingClientRect();
      const deltaX = from.left - to.left;
      const deltaY = from.top - to.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) return;

      rowAnimations.current.get(id)?.cancel();
      const previousFallback = rowFallbackAnimations.current.get(id);
      if (previousFallback) {
        window.cancelAnimationFrame(previousFallback.raf);
        if (previousFallback.timer !== null) window.clearTimeout(previousFallback.timer);
        previousFallback.node.style.removeProperty("transition");
        previousFallback.node.style.removeProperty("transform");
        previousFallback.node.style.zIndex = "";
        rowFallbackAnimations.current.delete(id);
      }

      if (!motionEnabled) return;

      if (typeof node.animate === "function") {
        node.style.zIndex = "9";
        const animation = node.animate(
          [
            { transform: `translate(${deltaX}px, ${deltaY}px) scale(0.985)` },
            { transform: "translate(0, 0) scale(1)" },
          ],
          { duration: 850, easing: "cubic-bezier(0.2, 0.85, 0.25, 1)" },
        );
        rowAnimations.current.set(id, animation);
        const cleanUpAnimation = () => {
          if (rowAnimations.current.get(id) === animation) {
            rowAnimations.current.delete(id);
            node.style.zIndex = "";
          }
        };
        animation.addEventListener("finish", cleanUpAnimation, { once: true });
        animation.addEventListener("cancel", cleanUpAnimation, { once: true });
      } else {
        node.style.zIndex = "9";
        node.style.setProperty("transition", "none", "important");
        node.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(0.985)`;
        void node.offsetHeight;

        const fallback: RowFallbackAnimation = { node, raf: 0, timer: null };
        fallback.raf = window.requestAnimationFrame(() => {
          node.style.setProperty(
            "transition",
            "transform 850ms cubic-bezier(0.2, 0.85, 0.25, 1)",
            "important",
          );
          node.style.transform = "translate(0, 0) scale(1)";
          fallback.timer = window.setTimeout(() => {
            if (rowFallbackAnimations.current.get(id) === fallback) {
              node.style.removeProperty("transition");
              node.style.removeProperty("transform");
              node.style.zIndex = "";
              rowFallbackAnimations.current.delete(id);
            }
          }, 900);
        });
        rowFallbackAnimations.current.set(id, fallback);
      }
    });
    previousRowPositions.current.clear();
  }, [motionEnabled, sortedClasses]);

  const activeOption = timeframeOptions.find((option) => option.id === timeframe)!;
  const celebrationDeltas = useMemo(
    () => new Map(celebration?.items.map((item) => [item.id, item.delta]) ?? []),
    [celebration],
  );
  const celebratingClasses = payload.classes.filter((classroom) => celebrationDeltas.has(classroom.id));
  const liveAnnouncement = celebratingClasses
    .map((classroom) => `${classroom.name} now has ${classroom.today} ${classroom.today === 1 ? "star" : "stars"}`)
    .join("; ");
  const sidebarProgress = bearySidebarProgress(payload, bearyAnimation);
  const activeLunchGroup = payload.lunchGroups.find(
    (group) => group.id === payload.activeLunchGroupId,
  ) ?? LUNCH_GROUPS[0];
  const activeSeason = seasonalThemeFor(payload.seasonalTheme);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen can be blocked by the browser; the display still works normally.
    }
  }

  function toggleMotion() {
    const nextMotionEnabled = !motionEnabled;
    motionEnabledRef.current = nextMotionEnabled;
    setMotionEnabled(nextMotionEnabled);
    if (!nextMotionEnabled) {
      if (lunchEndRevealTimer.current !== null) {
        window.clearTimeout(lunchEndRevealTimer.current);
        lunchEndRevealTimer.current = null;
      }
      setLunchEndCeremony((current) => current ? { ...current, phase: "winners" } : current);
    }
  }

  return (
    <main
      className={`board-shell ${motionEnabled ? "motion-on" : "motion-off"}`}
      data-seasonal-theme={activeSeason.name}
      data-season={activeSeason.season}
    >
      {activeSeason.season === "everyday" ? (
        <div className="background-doodles" aria-hidden="true">
          <span>★</span>
          <span>●</span>
          <span>◆</span>
          <span>★</span>
          <span>▲</span>
        </div>
      ) : (
        <SeasonalDecor theme={activeSeason.name} />
      )}

      <header className="board-header">
        <a className="brand" href="#scoreboard" aria-label="Lunch Stars home">
          <span>
            <strong>{activeLunchGroup.name} Lunch Stars</strong>
          </span>
        </a>
        <div className="board-header__actions">
          <span className={`live-pill live-pill--${connection}`} aria-live="polite">
            <span aria-hidden="true" />
            {connection === "live" ? "Live" : connection === "loading" ? "Waking up…" : "Preview"}
          </span>
          <button className="quiet-button" type="button" onClick={toggleFullscreen}>
            <span aria-hidden="true">{isFullscreen ? "↙" : "⛶"}</span>
            {isFullscreen ? "Exit big screen" : "Big screen"}
          </button>
          <button
            className="quiet-button motion-toggle"
            type="button"
            aria-pressed={motionEnabled}
            onClick={toggleMotion}
          >
            <span aria-hidden="true">{motionEnabled ? "✨" : "○"}</span>
            {motionEnabled ? "Celebrations on" : "Celebrations off"}
          </button>
          <a className="teacher-link" href="/teacher">
            <span aria-hidden="true">🔑</span>
            Teacher
          </a>
          <button
            className="quiet-button board-lock-button"
            type="button"
            onClick={() => void lockLunchStars()}
          >
            <span aria-hidden="true">🔒</span>
            Lock
          </button>
        </div>
      </header>

      <section className="projector-stage" aria-labelledby="scoreboard-title">
        <div className="projector-stage__main">
          <p className="scoreboard-date eyebrow">{activeOption.icon} {todayLabel}</p>

          <div className="scoreboard-toolbar">
            <nav className="timeframe-tabs" aria-label="Choose a time period">
              {timeframeOptions.map((option) => (
                <button
                  className={timeframe === option.id ? "is-active" : ""}
                  type="button"
                  aria-pressed={timeframe === option.id}
                  aria-label={`${option.label}: ${option.pictureCount} lunch plate${option.pictureCount === 1 ? "" : "s"}`}
                  onClick={() => {
                    previousRowPositions.current.clear();
                    setTimeframe(option.id);
                  }}
                  key={option.id}
                >
                  <span className="timeframe-tabs__picture" aria-hidden="true">
                    {Array.from({ length: option.pictureCount }, (_, index) => (
                      <i key={index}>{option.pictureIcon}</i>
                    ))}
                  </span>
                  <span className="timeframe-tabs__label">{option.label}</span>
                </button>
              ))}
            </nav>
          </div>

          <section className="scoreboard" id="scoreboard" aria-labelledby="scoreboard-title">
            <h1 className="sr-only" id="scoreboard-title">{activeOption.label} classroom leaderboard</h1>
            {sortedClasses.length > 0 ? (
              <VerticalLeaderboard
                classes={sortedClasses}
                timeframe={timeframe}
                celebrationDeltas={celebrationDeltas}
                celebrationKey={celebration?.nonce ?? 0}
                registerRow={registerRow}
              />
            ) : (
              <div className="scoreboard-empty">
                <span aria-hidden="true">☆</span>
                <h2>No classrooms in {activeLunchGroup.name} yet</h2>
                <p>Use the Teacher page to assign classrooms to this lunch group.</p>
              </div>
            )}
          </section>
        </div>

        <aside className="school-summary"
          style={{ "--beary-sidebar-fill": sidebarProgress.fillRatio } as React.CSSProperties}
          aria-label={`${activeLunchGroup.name} stars`}
        >
          <div
            className="school-summary__magic-fill"
            role="progressbar"
            aria-label={sidebarProgress.label}
            aria-valuemin={0}
            aria-valuemax={sidebarProgress.goal}
            aria-valuenow={sidebarProgress.value}
          >
            <span aria-hidden="true">
              <i /><i /><i /><i /><i /><i /><i /><i />
            </span>
          </div>
          <div className="school-summary__title">
            <span className="school-summary__total" aria-label={`${payload.schoolTotalToday} current stars`}>
              <strong>{payload.schoolTotalToday}</strong>
              <span aria-hidden="true">★</span>
              <small>current stars</small>
            </span>
            <div>
              <strong>Feed Beary!</strong>
              <small>Watch Beary grow</small>
            </div>
          </div>
          <GroupStarBearcat
            swoleBearyName={payload.swoleBeary}
            progressTotal={bearyProgressTotal(payload)}
            todayTotal={payload.schoolTotalToday}
            thresholds={payload.bearyThresholds}
            presentation={bearyAnimation}
            motionEnabled={motionEnabled}
            onFeedAnimationEnd={(phaseToken) => dispatchBearyAnimation({
              type: "FEED_FINISHED",
              phaseToken,
              thresholds: bearyThresholdsRef.current,
            })}
            onFanfareAnimationEnd={(phaseToken) => dispatchBearyAnimation({
              type: "FANFARE_FINISHED",
              phaseToken,
              thresholds: bearyThresholdsRef.current,
            })}
            onSwoleActionAnimationEnd={(phaseToken) => dispatchBearyAnimation({
              type: "SWOLE_ACTION_FINISHED",
              phaseToken,
              thresholds: bearyThresholdsRef.current,
            })}
          />
        </aside>
      </section>

      <footer className="board-footer">
        <p>No student names or information are collected.</p>
      </footer>

      {lunchEndCeremony ? (
        <LunchEndCeremony
          ceremony={lunchEndCeremony}
          motionEnabled={motionEnabled}
          onDismiss={dismissLunchEndCeremony}
        />
      ) : null}

      <p className="sr-only" aria-live="polite" aria-atomic="true">{liveAnnouncement}</p>
    </main>
  );
}
