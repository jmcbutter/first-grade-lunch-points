"use client";

import Link from "next/link";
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

const timeframeOptions: Array<{
  id: Timeframe;
  icon: string;
  label: string;
  pictureIcon: string;
  pictureCount: number;
}> = [
  { id: "today", icon: "☀️", label: "Today", pictureIcon: "🍽️", pictureCount: 1 },
  { id: "week", icon: "🗓️", label: "5 lunches", pictureIcon: "🍽️", pictureCount: 5 },
  { id: "month", icon: "🌙", label: "This month", pictureIcon: "🧺", pictureCount: 5 },
];

type ScoreSnapshot = Pick<LunchClass, "today" | "week" | "month">;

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
  const schoolTotalToday = candidate.schoolTotalToday
    ?? candidate.classes.reduce((sum, classroom) => sum + classroom.today, 0);
  const progressCandidate = candidate.bearyProgress as Partial<LeaderboardPayload["bearyProgress"]> | undefined;
  return {
    classes: candidate.classes,
    updatedAt: candidate.updatedAt ?? new Date().toISOString(),
    schoolTotalToday,
    bearyThresholds: normalizeBearyThresholds(candidate.bearyThresholds),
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

function StopStarPicture({ points }: { points: number }) {
  const safePoints = Math.max(0, Math.floor(points));

  return (
    <span className="lunch-stop__free-stars" aria-hidden="true">
      {Array.from({ length: safePoints }, (_, starIndex) => <i key={starIndex}>★</i>)}
    </span>
  );
}

function TodayBoard({
  classes,
  celebrationDeltas,
  celebrationKey,
  registerRow,
}: {
  classes: LunchClass[];
  celebrationDeltas: Map<number, number>;
  celebrationKey: number;
  registerRow: (id: number, node: HTMLElement | null) => void;
}) {
  const maxScore = Math.max(...classes.map((classroom) => classroom.today), 0);
  const ranks = new Map<number, number>();
  let denseRank = 0;
  let priorScore: number | null = null;
  classes.forEach((classroom) => {
    if (classroom.today !== priorScore) denseRank += 1;
    ranks.set(classroom.id, denseRank);
    priorScore = classroom.today;
  });

  return (
    <div
      className="vertical-leaderboard"
      style={{ "--lane-count": classes.length } as React.CSSProperties}
      data-density={classes.length <= 6 ? "roomy" : classes.length <= 8 ? "medium" : "crowded"}
      role="list"
      aria-label="Today’s vertical classroom star leaderboard"
    >
      {classes.map((classroom) => {
        const tiedForLead = maxScore > 0 && classroom.today === maxScore;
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
              <span className="leaderboard-lane__rank is-leading" aria-label="Leading today">👑</span>
            ) : (
              <span className="sr-only">Position {ranks.get(classroom.id)}</span>
            )}
            <StarTower
              count={classroom.today}
              scaleCount={maxScore}
              awardDelta={awardDelta}
              celebrationKey={celebrationKey + classroom.id}
              label={`${classroom.today} lunchtime ${classroom.today === 1 ? "star" : "stars"} today`}
            />
            <div className="leaderboard-lane__class">
              <div className={`mascot-sticker shape-${classroom.shape ?? "circle"}`} data-star-target aria-hidden="true">
                <ClassroomAvatar avatarKey={classroom.avatarKey} mascot={classroom.mascot} />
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

function JourneyBoard({
  classes,
  timeframe,
  celebrationDeltas,
  registerRow,
}: {
  classes: LunchClass[];
  timeframe: Exclude<Timeframe, "today">;
  celebrationDeltas: Map<number, number>;
  registerRow: (id: number, node: HTMLElement | null) => void;
}) {
  const isWeek = timeframe === "week";

  return (
    <div className="journey-board" role="list" aria-label={`${isWeek ? "Weekly" : "Monthly"} classroom totals`}>
      {classes.map((classroom) => {
        const trail = isWeek ? classroom.daily ?? [] : classroom.weekly ?? [];
        const fallbackLength = 5;
        const normalizedTrail = Array.from({ length: Math.max(fallbackLength, trail.length) }, (_, index) =>
          trail[index] ?? { label: `${index + 1}`, points: 0 },
        );

        return (
          <article
            className={`journey-row${celebrationDeltas.has(classroom.id) ? " is-new-star" : ""}`}
            style={{ "--class-color": classroomAccentColor(classroom.id) } as React.CSSProperties}
            role="listitem"
            data-classroom-id={classroom.id}
            ref={(node) => registerRow(classroom.id, node)}
            key={classroom.id}
          >
            <div className={`journey-row__mascot shape-${classroom.shape ?? "circle"}`} data-star-target aria-hidden="true">
              <ClassroomAvatar avatarKey={classroom.avatarKey} mascot={classroom.mascot} />
            </div>
            <div className="journey-row__identity">
              <h2>{classroom.name}</h2>
              <span>{isWeek ? "Five lunch stops" : "Weeks on the path"}</span>
            </div>
            <div className="lunch-path" role="list" aria-label={`${classroom.name} ${isWeek ? "daily" : "weekly"} star totals`}>
              {normalizedTrail.map((stop, index) => (
                <div
                  className={`lunch-stop${stop.points > 0 ? " lunch-stop--filled" : ""}`}
                  role="listitem"
                  aria-label={`${stop.label}: ${stop.points} ${stop.points === 1 ? "star" : "stars"}`}
                  key={`${stop.label}-${index}`}
                >
                  <span className="lunch-stop__icon" aria-hidden="true">{isWeek ? "🍽️" : "🧺"}</span>
                  <StopStarPicture points={stop.points} />
                  <span className="lunch-stop__label" aria-hidden="true">{stop.label}</span>
                </div>
              ))}
            </div>
            <div className="journey-total" aria-label={`${metricFor(classroom, timeframe)} stars ${isWeek ? "this week" : "this month"}`}>
              <span className="journey-total__number" aria-hidden="true">{metricFor(classroom, timeframe)}</span>
              <span aria-hidden="true">★</span>
            </div>
            {celebrationDeltas.has(classroom.id) ? (
              <span className="award-pop award-pop--journey" aria-hidden="true">
                {Array.from(
                  { length: Math.min(celebrationDeltas.get(classroom.id) ?? 0, 4) },
                  (_, index) => <i key={index}>★</i>,
                )}
              </span>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

export function LunchStarsBoard() {
  const [timeframe, setTimeframe] = useState<Timeframe>("today");
  const [payload, setPayload] = useState<LeaderboardPayload>({
    classes: fallbackClasses,
    updatedAt: "",
    schoolTotalToday: fallbackClasses.reduce((sum, classroom) => sum + classroom.today, 0),
    bearyThresholds: { ...DEFAULT_BEARY_THRESHOLDS },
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
  const refreshSequence = useRef(0);
  const celebrationTimer = useRef<number | null>(null);
  const [celebration, setCelebration] = useState<StarCelebration | null>(null);
  const rowNodes = useRef<Map<number, HTMLElement>>(new Map());
  const previousRowPositions = useRef<Map<number, { top: number; left: number }>>(new Map());
  const rowAnimations = useRef<Map<number, Animation>>(new Map());
  const rowFallbackAnimations = useRef<Map<number, RowFallbackAnimation>>(new Map());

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
      if (!response.ok) throw new Error("Leaderboard is unavailable");
      const nextPayload = parseLeaderboard(await response.json());
      if (!nextPayload) throw new Error("Leaderboard response was incomplete");
      if (requestId !== refreshSequence.current) return;

      const increased = nextPayload.classes
        .map((classroom) => {
          const previous = previousMetrics.current.get(classroom.id);
          return previous && classroom.today > previous.today
            ? { id: classroom.id, delta: classroom.today - previous.today }
            : null;
        })
        .filter((item): item is { id: number; delta: number } => item !== null);
      const before = new Map(previousMetrics.current);
      const hadScoreBaseline = previousMetrics.current.size > 0;
      const previousSchoolTotal = [...before.values()].reduce(
        (sum, classroom) => sum + classroom.today,
        0,
      );
      const previousBearyTotal = bearyTotalRef.current;
      const nextBearyTotal = bearyProgressTotal(nextPayload);
      previousMetrics.current = new Map(
        nextPayload.classes.map((classroom) => [
          classroom.id,
          { today: classroom.today, week: classroom.week, month: classroom.month },
        ]),
      );
      captureRowPositions();
      setPayload(nextPayload);
      bearyThresholdsRef.current = nextPayload.bearyThresholds;
      bearyTotalRef.current = nextBearyTotal;
      dispatchBearyAnimation({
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
  }, [captureRowPositions]);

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

  return (
    <main className={`board-shell ${motionEnabled ? "motion-on" : "motion-off"}`}>
      <div className="background-doodles" aria-hidden="true">
        <span>★</span>
        <span>●</span>
        <span>◆</span>
        <span>★</span>
        <span>▲</span>
      </div>

      <header className="board-header">
        <a className="brand" href="#scoreboard" aria-label="Lunch Stars home">
          <span className="brand__sun" aria-hidden="true">☀</span>
          <span>
            <strong>Lunch Stars</strong>
            <small>Kind choices shine</small>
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
            onClick={() => setMotionEnabled((enabled) => !enabled)}
          >
            <span aria-hidden="true">{motionEnabled ? "✨" : "○"}</span>
            {motionEnabled ? "Celebrations on" : "Celebrations off"}
          </button>
          <Link className="teacher-link" href="/teacher">
            <span aria-hidden="true">🔑</span>
            Teacher
          </Link>
        </div>
      </header>

      <section className="projector-stage" aria-labelledby="scoreboard-title">
        <div className="projector-stage__main">
          <div className="scoreboard-toolbar">
            <div className="scoreboard-intro">
              <p className="eyebrow">{activeOption.icon} {todayLabel}</p>
              <h1 id="scoreboard-title">
                {timeframe === "today"
                  ? "Find your classroom!"
                  : timeframe === "week"
                    ? "Follow the lunch plates"
                    : "Follow the picnic baskets"}
              </h1>
              <p className="scoreboard-intro__prompt" aria-hidden="true">
                {timeframe === "today"
                  ? "⬇️  Watch each new star fall."
                  : timeframe === "week"
                    ? "🍽️  One picture for every lunch."
                    : "🧺  One picture for every week."}
              </p>
            </div>

            <nav className="timeframe-tabs" aria-label="Choose a time period">
              {timeframeOptions.map((option) => (
                <button
                  className={timeframe === option.id ? "is-active" : ""}
                  type="button"
                  aria-pressed={timeframe === option.id}
                  aria-label={`${option.label}: ${option.pictureCount} ${option.pictureIcon === "🍽️" ? "lunch plate" : "picnic basket"}${option.pictureCount === 1 ? "" : "s"}`}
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

          <div className="scoreboard-kind-row" aria-label="Stars celebrate calm voices, clean tables, and helping hands">
            <span><b aria-hidden="true">🤫</b><small>Calm voice</small></span>
            <span><b aria-hidden="true">🧽</b><small>Clean table</small></span>
            <span><b aria-hidden="true">🤝</b><small>Helping hands</small></span>
          </div>

          <section className="scoreboard" id="scoreboard" aria-label={`${activeOption.label} classroom leaderboard`}>
            {timeframe === "today" ? (
              <TodayBoard
                classes={sortedClasses}
                celebrationDeltas={celebrationDeltas}
                celebrationKey={celebration?.nonce ?? 0}
                registerRow={registerRow}
              />
            ) : (
              <JourneyBoard
                classes={sortedClasses}
                timeframe={timeframe}
                celebrationDeltas={celebrationDeltas}
                registerRow={registerRow}
              />
            )}
          </section>
        </div>

        <aside className="school-summary"
          style={{ "--beary-sidebar-fill": sidebarProgress.fillRatio } as React.CSSProperties}
          aria-label="Whole group stars"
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
            <span className="school-summary__total" aria-label={`${payload.schoolTotalToday} stars today`}>
              <strong>{payload.schoolTotalToday}</strong>
              <span aria-hidden="true">★</span>
              <small>stars today</small>
            </span>
            <div>
              <strong>Feed Beary!</strong>
              <small>Watch Beary grow</small>
            </div>
          </div>
          <GroupStarBearcat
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
        <p><span aria-hidden="true">💛</span> We cheer for every classroom.</p>
        <p>No student names or information are collected.</p>
      </footer>

      <p className="sr-only" aria-live="polite" aria-atomic="true">{liveAnnouncement}</p>
    </main>
  );
}
