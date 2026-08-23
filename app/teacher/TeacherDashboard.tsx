"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ActivityItem,
  type LeaderboardPayload,
  type LunchClass,
} from "../lunch-stars-types";
import { announceLunchStarsChange } from "../lunch-stars-live";
import {
  CLASSROOM_VISUAL_PRESETS,
  MAX_CLASSROOMS,
  classroomAccentColor,
} from "../classroom-visuals";
import { CLASSROOM_AVATAR_OPTIONS } from "../classroom-avatars";
import { ClassroomAvatar } from "../ClassroomAvatar";
import {
  BEARY_THRESHOLD_KEYS,
  DEFAULT_BEARY_DAILY_DROP_LIMIT,
  DEFAULT_BEARY_THRESHOLDS,
  validBearyDailyDropLimit,
  type BearyThresholds,
} from "../beary-thresholds";
import {
  BEARY_STAGE_LABELS,
  bearyStageProgressFrom,
  isBearyStage,
  normalizeBearyThresholds,
  validBearyThresholds,
  type BearyStage,
} from "../beary-stages";

type AuthState = "checking" | "signed-out" | "signed-in";

async function getErrorMessage(response: Response, fallback: string) {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? fallback;
  } catch {
    return fallback;
  }
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Chicago",
  }).format(date);
}

function LoginCard({ onSignedIn }: { onSignedIn: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (!response.ok) {
        setError(await getErrorMessage(response, "That PIN did not match."));
        return;
      }
      setPin("");
      onSignedIn();
    } catch {
      setError("The teacher corner could not connect. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="login-card" aria-labelledby="login-title">
      <div className="login-card__art" aria-hidden="true">
        <span>⭐</span>
        <span>🍎</span>
      </div>
      <p className="eyebrow">Adults only</p>
      <h1 id="login-title">Welcome, lunch helper!</h1>
      <p>Enter the teacher PIN to give or undo stars.</p>
      <form onSubmit={submit}>
        <label htmlFor="teacher-pin">Teacher PIN</label>
        <input
          id="teacher-pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          value={pin}
          maxLength={32}
          onChange={(event) => setPin(event.target.value)}
          placeholder="••••"
          required
        />
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="primary-button" type="submit" disabled={isSubmitting || !pin}>
          {isSubmitting ? "Opening…" : "Open teacher corner"}
          <span aria-hidden="true">→</span>
        </button>
      </form>
      <p className="privacy-note"><span aria-hidden="true">🛡️</span> Classroom totals only—no student data.</p>
    </section>
  );
}

function TeacherClassCard({
  classroom,
  selected,
  justAwarded,
  onToggle,
}: {
  classroom: LunchClass;
  selected: boolean;
  justAwarded: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      className={`teacher-class-card${selected ? " is-selected" : ""}${justAwarded ? " just-awarded" : ""}`}
      style={{ "--class-color": classroomAccentColor(classroom.id) } as React.CSSProperties}
      type="button"
      aria-pressed={selected}
      aria-label={`${selected ? "Remove" : "Choose"} ${classroom.name}, currently ${classroom.today} stars today`}
      onClick={onToggle}
    >
      <span className={`teacher-class-card__mascot shape-${classroom.shape ?? "circle"}`} aria-hidden="true">
        <ClassroomAvatar avatarKey={classroom.avatarKey} mascot={classroom.mascot} />
      </span>
      <span className="teacher-class-card__name">{classroom.name}</span>
      <span className="teacher-class-card__score">
        <strong>{classroom.today}</strong>
        <span aria-hidden="true">★</span>
        <small>today</small>
      </span>
      <span className="teacher-class-card__check" aria-hidden="true">{selected ? "✓" : "+"}</span>
      {justAwarded ? <span className="teacher-class-card__award" aria-hidden="true">+1 ★</span> : null}
    </button>
  );
}

function ClassroomEditorRow({
  classroom,
  classes,
  onSaved,
  onSignedOut,
}: {
  classroom: LunchClass;
  classes: LunchClass[];
  onSaved: () => Promise<void>;
  onSignedOut: () => void;
}) {
  const [name, setName] = useState(classroom.name);
  const [avatarKey, setAvatarKey] = useState<string | null>(classroom.avatarKey ?? null);
  const [status, setStatus] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const normalized = name.trim().replace(/\s+/g, " ");
  const hasChanges = Boolean(normalized) && (
    normalized !== classroom.name || avatarKey !== (classroom.avatarKey ?? null)
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasChanges || isSaving) return;
    setIsSaving(true);
    setStatus("");
    try {
      const response = await fetch(`/api/classes/${classroom.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: normalized, avatarKey }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setStatus(await getErrorMessage(response, "Could not save that classroom."));
        return;
      }
      const result = (await response.json()) as {
        swappedWithId?: number | null;
        updatedClassIds?: number[];
      };
      announceLunchStarsChange(
        "class-updated",
        result.updatedClassIds ?? [classroom.id],
      );
      await onSaved();
      setStatus(result.swappedWithId ? "Saved — classroom pictures swapped." : "Saved");
      window.setTimeout(() => setStatus(""), 1800);
    } catch {
      setStatus("Could not save that classroom.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      className="classroom-editor"
      style={{ "--class-color": classroomAccentColor(classroom.id) } as React.CSSProperties}
      onSubmit={save}
    >
      <div className={`classroom-editor__preview shape-${classroom.shape ?? "circle"}`} aria-hidden="true">
        <ClassroomAvatar avatarKey={avatarKey} mascot={classroom.mascot} />
      </div>
      <label className="classroom-editor__name" htmlFor={`class-name-${classroom.id}`}>
        Classroom label
        <input
          id={`class-name-${classroom.id}`}
          value={name}
          maxLength={40}
          onChange={(event) => {
            setName(event.target.value);
            setStatus("");
          }}
        />
      </label>
      <fieldset className="class-avatar-picker">
        <legend>Classroom avatar</legend>
        <div>
          <label className={avatarKey === null ? "is-selected" : ""}>
            <input
              type="radio"
              name={`class-avatar-${classroom.id}`}
              checked={avatarKey === null}
              onChange={() => {
                setAvatarKey(null);
                setStatus("");
              }}
            />
            <span className="class-avatar-picker__picture" aria-hidden="true">
              <ClassroomAvatar avatarKey={null} mascot={classroom.mascot} />
            </span>
            <small>Animal friend</small>
          </label>
          {CLASSROOM_AVATAR_OPTIONS.map((option) => {
            const owner = classes.find(
              (item) => item.id !== classroom.id && item.avatarKey === option.key,
            );
            return (
              <label
                className={avatarKey === option.key ? "is-selected" : ""}
                key={option.key}
              >
                <input
                  type="radio"
                  name={`class-avatar-${classroom.id}`}
                  value={option.key}
                  checked={avatarKey === option.key}
                  aria-label={`${option.label}${owner ? `, currently with ${owner.name}; choosing it swaps their pictures` : ""}`}
                  onChange={() => {
                    setAvatarKey(option.key);
                    setStatus("");
                  }}
                />
                <span className="class-avatar-picker__picture" aria-hidden="true">
                  <ClassroomAvatar avatarKey={option.key} mascot={classroom.mascot} />
                </span>
                <small>{owner ? `With ${owner.name}` : option.label}</small>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="classroom-editor__actions">
        <small role="status">{status}</small>
        <button type="submit" disabled={isSaving || !hasChanges}>
          {isSaving ? "Saving…" : "Save classroom"}
        </button>
      </div>
    </form>
  );
}

function AddClassroomForm({
  classes,
  onAdded,
  onSignedOut,
}: {
  classes: LunchClass[];
  onAdded: () => Promise<void>;
  onSignedOut: () => void;
}) {
  const usedMascots = useMemo(
    () => new Set(classes.map((classroom) => classroom.mascot)),
    [classes],
  );
  const availablePresets = useMemo(
    () => CLASSROOM_VISUAL_PRESETS.filter((preset) => !usedMascots.has(preset.mascot)),
    [usedMascots],
  );
  const [name, setName] = useState("");
  const [mascot, setMascot] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const isAtLimit = classes.length >= MAX_CLASSROOMS;
  const selectedMascot = availablePresets.some((preset) => preset.mascot === mascot)
    ? mascot
    : availablePresets[0]?.mascot ?? "";

  async function addClassroom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = name.trim().replace(/\s+/g, " ");
    if (!normalized || !selectedMascot || isAdding || isAtLimit) return;
    setIsAdding(true);
    setStatus("");
    setError("");
    try {
      const response = await fetch("/api/classes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: normalized, mascot: selectedMascot }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "Could not add that classroom."));
        return;
      }
      const payload = (await response.json()) as { class?: { id?: number; name?: string; mascot?: string } };
      const createdId = payload.class?.id;
      announceLunchStarsChange("class-added", createdId ? [createdId] : undefined);
      setName("");
      setStatus(`${payload.class?.mascot ?? selectedMascot} ${payload.class?.name ?? normalized} is ready!`);
      await onAdded();
    } catch {
      setError("Could not add that classroom. Please try again.");
    } finally {
      setIsAdding(false);
    }
  }

  if (isAtLimit || availablePresets.length === 0) {
    return (
      <div className="classroom-limit" role="status">
        <span aria-hidden="true">🎉</span>
        <div>
          <strong>All {MAX_CLASSROOMS} classroom friends are ready.</strong>
          <small>You can still change their labels and pictures below.</small>
        </div>
      </div>
    );
  }

  return (
    <form className="add-classroom" onSubmit={addClassroom}>
      <div className="add-classroom__heading">
        <span aria-hidden="true">➕</span>
        <div>
          <h3>Add a classroom friend</h3>
          <p>Use a room or teacher name—no student names.</p>
        </div>
      </div>
      <label className="add-classroom__name" htmlFor="new-class-name">
        Classroom label
        <input
          id="new-class-name"
          value={name}
          maxLength={40}
          placeholder="For example: Room 104"
          onChange={(event) => {
            setName(event.target.value);
            setError("");
            setStatus("");
          }}
          required
        />
      </label>
      <fieldset className="mascot-picker">
        <legend>Choose a picture friend</legend>
        <div>
          {CLASSROOM_VISUAL_PRESETS.map((preset) => {
            const isUsed = usedMascots.has(preset.mascot);
            return (
              <label
                className={`${selectedMascot === preset.mascot ? "is-selected" : ""}${isUsed ? " is-used" : ""}`}
                style={{ "--class-color": preset.color } as React.CSSProperties}
                key={preset.mascot}
              >
                <input
                  type="radio"
                  name="new-class-mascot"
                  value={preset.mascot}
                  checked={selectedMascot === preset.mascot}
                  disabled={isUsed}
                  aria-label={`${preset.label} picture friend${isUsed ? ", already in use" : ""}`}
                  onChange={() => {
                    setMascot(preset.mascot);
                    setError("");
                    setStatus("");
                  }}
                />
                <span className={`shape-${preset.shape}`} aria-hidden="true">{preset.mascot}</span>
                <small>{isUsed ? "In use" : preset.label}</small>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="add-classroom__actions">
        <div aria-live="polite">
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          {status ? <p className="form-success" role="status">{status}</p> : null}
        </div>
        <button type="submit" disabled={isAdding || !name.trim() || !selectedMascot}>
          {isAdding ? "Adding…" : "Add classroom"}
        </button>
      </div>
    </form>
  );
}

const bearyStageSettings: Array<{
  stage: Exclude<BearyStage, "baby">;
  key: keyof BearyThresholds;
  shortLabel: string;
}> = [
  { stage: "toddler", key: "toddler", shortLabel: "Toddler" },
  { stage: "kid", key: "kid", shortLabel: "Kid" },
  { stage: "teen", key: "teen", shortLabel: "Cool teen" },
  { stage: "adult", key: "adult", shortLabel: "Office adult" },
  { stage: "swole", key: "swole", shortLabel: "Swole" },
];

function BearyStageSettings({
  thresholds,
  dayStartStage,
  earnedStars,
  dailyDropLimit,
  onSaved,
  onSignedOut,
}: {
  thresholds: BearyThresholds;
  dayStartStage: BearyStage;
  earnedStars: number;
  dailyDropLimit: number;
  onSaved: () => Promise<void>;
  onSignedOut: () => void;
}) {
  const [draft, setDraft] = useState<Record<keyof BearyThresholds, string>>({
    toddler: String(thresholds.toddler),
    kid: String(thresholds.kid),
    teen: String(thresholds.teen),
    adult: String(thresholds.adult),
    swole: String(thresholds.swole),
  });
  const [dailyDropDraft, setDailyDropDraft] = useState(String(dailyDropLimit));
  const [status, setStatus] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const parsedDraft = {
    toddler: Number(draft.toddler),
    kid: Number(draft.kid),
    teen: Number(draft.teen),
    adult: Number(draft.adult),
    swole: Number(draft.swole),
  };
  const allFilled = BEARY_THRESHOLD_KEYS.every((key) => draft[key].trim().length > 0);
  const allWholePositive = allFilled && BEARY_THRESHOLD_KEYS.every(
    (key) => Number.isSafeInteger(parsedDraft[key]) && parsedDraft[key] >= 1 && parsedDraft[key] <= 999,
  );
  const parsedDailyDropLimit = Number(dailyDropDraft);
  const dailyDropError = dailyDropDraft.trim().length === 0
    ? "Choose a daily stage goal, or use 0 to turn stage drops off."
    : !validBearyDailyDropLimit(parsedDailyDropLimit)
      ? "The daily stage goal must be a whole number from 0 to 999."
      : "";
  const thresholdError = !allFilled
    ? "Give every stage a star goal."
    : !allWholePositive
      ? "Use whole numbers from 1 to 999."
      : !validBearyThresholds(parsedDraft)
        ? "Each stage needs more stars than the stage before it."
        : "";
  const previewThresholds = thresholdError ? thresholds : parsedDraft;
  const preview = bearyStageProgressFrom(dayStartStage, earnedStars, previewThresholds);
  const draftMatchesSaved = BEARY_THRESHOLD_KEYS.every(
    (key) => draft[key] === String(thresholds[key]),
  ) && dailyDropDraft === String(dailyDropLimit);
  const hasChanges = !thresholdError && !dailyDropError && !draftMatchesSaved;

  function resetDraft() {
    setDraft({
      toddler: String(thresholds.toddler),
      kid: String(thresholds.kid),
      teen: String(thresholds.teen),
      adult: String(thresholds.adult),
      swole: String(thresholds.swole),
    });
    setDailyDropDraft(String(dailyDropLimit));
    setStatus("");
    setSaveError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (thresholdError || dailyDropError || !hasChanges || isSaving) return;
    setIsSaving(true);
    setStatus("");
    setSaveError("");
    try {
      const response = await fetch("/api/settings/beary", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...parsedDraft,
          dailyDropLimit: parsedDailyDropLimit,
        }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setSaveError(await getErrorMessage(response, "Beary’s stage goals could not be saved."));
        return;
      }
      const result = (await response.json()) as {
        bearyThresholds?: unknown;
        bearyDailyDropLimit?: unknown;
      };
      const savedThresholds = normalizeBearyThresholds(result.bearyThresholds ?? parsedDraft);
      const savedDailyDropLimit = validBearyDailyDropLimit(result.bearyDailyDropLimit)
        ? Number(result.bearyDailyDropLimit)
        : parsedDailyDropLimit;
      setDraft({
        toddler: String(savedThresholds.toddler),
        kid: String(savedThresholds.kid),
        teen: String(savedThresholds.teen),
        adult: String(savedThresholds.adult),
        swole: String(savedThresholds.swole),
      });
      setDailyDropDraft(String(savedDailyDropLimit));
      setStatus("Saved! Beary’s growing and daily stage goals are ready.");
      announceLunchStarsChange("beary-settings-updated");
      await onSaved();
    } catch {
      setSaveError("Beary’s stage goals could not be saved. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <details
      className="beary-settings"
      onToggle={(event) => {
        if (event.currentTarget.open) resetDraft();
      }}
    >
      <summary>
        <span aria-hidden="true">🐾</span>
        Beary’s stages
        <small>Baby → Toddler → Kid → Cool teen → Office adult → Swole</small>
      </summary>
      <form className="beary-settings__content" onSubmit={save}>
        <div className="beary-settings__heading">
          <div>
            <strong>Choose when Beary grows up</strong>
            <p>Enter the total stars Beary needs to reach each new stage.</p>
          </div>
          <div className="beary-settings__now" aria-live="polite">
            <Image
              src={`/beary-${preview.stage}-closed.png`}
              width={120}
              height={132}
              alt=""
              unoptimized
            />
            <span>
              <small>With {earnedStars} ★ this school day</small>
              <strong>{BEARY_STAGE_LABELS[preview.stage]}</strong>
              {preview.nextStage ? (
                <small>{preview.starsToNext} ★ until {BEARY_STAGE_LABELS[preview.nextStage]}</small>
              ) : (
                <small>Biggest stage reached!</small>
              )}
            </span>
          </div>
        </div>

        <div className="beary-stage-grid">
          <div className={`beary-stage-card${preview.stage === "baby" ? " is-current" : ""}`}>
            <Image src="/beary-baby-closed.png" width={150} height={164} alt="" unoptimized />
            <strong>Baby</strong>
            <small>Starts at 0 ★</small>
          </div>
          {bearyStageSettings.map((item) => (
            <label
              className={`beary-stage-card${preview.stage === item.stage ? " is-current" : ""}`}
              key={item.key}
            >
              <Image
                src={`/beary-${item.stage}-closed.png`}
                width={150}
                height={164}
                alt=""
                unoptimized
              />
              <strong>{item.shortLabel}</strong>
              <span>
                <input
                  id={`beary-goal-${item.key}`}
                  name={item.key}
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="999"
                  step="1"
                  value={draft[item.key]}
                  aria-label={`Stars needed for ${BEARY_STAGE_LABELS[item.stage]}`}
                  aria-invalid={Boolean(thresholdError)}
                  aria-describedby={thresholdError ? "beary-threshold-error" : undefined}
                  onChange={(event) => {
                    setDraft((current) => ({ ...current, [item.key]: event.target.value }));
                    setStatus("");
                    setSaveError("");
                  }}
                />
                <b aria-hidden="true">★</b>
              </span>
            </label>
          ))}
        </div>

        <label className="beary-drop-setting" htmlFor="beary-daily-drop-limit">
          <span aria-hidden="true">🛡️</span>
          <span>
            <strong>Daily stage safety goal</strong>
            <small>Earn at least this many stars each day the board is used or Beary drops back one stage. Use 0 to turn drops off.</small>
          </span>
          <span>
            <input
              id="beary-daily-drop-limit"
              name="dailyDropLimit"
              type="number"
              inputMode="numeric"
              min="0"
              max="999"
              step="1"
              value={dailyDropDraft}
              aria-invalid={Boolean(dailyDropError)}
              aria-describedby={dailyDropError ? "beary-drop-limit-error" : undefined}
              onChange={(event) => {
                setDailyDropDraft(event.target.value);
                setStatus("");
                setSaveError("");
              }}
            />
            <b aria-hidden="true">★</b>
          </span>
        </label>

        <div className="beary-settings__actions">
          <div aria-live="polite">
            {thresholdError ? <p className="form-error" id="beary-threshold-error">{thresholdError}</p> : null}
            {dailyDropError ? <p className="form-error" id="beary-drop-limit-error">{dailyDropError}</p> : null}
            {saveError ? <p className="form-error" role="alert">{saveError}</p> : null}
            {status ? <p className="form-success" role="status">{status}</p> : null}
          </div>
          <button className="quiet-button" type="button" onClick={resetDraft} disabled={draftMatchesSaved || isSaving}>
            Put back saved goals
          </button>
          <button className="beary-settings__save" type="submit" disabled={!hasChanges || isSaving || Boolean(thresholdError) || Boolean(dailyDropError)}>
            {isSaving ? "Saving…" : "Save Beary’s stages"}
          </button>
        </div>
      </form>
    </details>
  );
}

function Dashboard({ onSignedOut }: { onSignedOut: () => void }) {
  const [classes, setClasses] = useState<LunchClass[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [bearyThresholds, setBearyThresholds] = useState<BearyThresholds>({
    ...DEFAULT_BEARY_THRESHOLDS,
  });
  const [bearyProgress, setBearyProgress] = useState<LeaderboardPayload["bearyProgress"]>({
    dayStartStage: "baby",
    earnedStars: 0,
    dailyDropLimit: DEFAULT_BEARY_DAILY_DROP_LIMIT,
  });
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isAwarding, setIsAwarding] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [lastAwardBatchId, setLastAwardBatchId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [celebration, setCelebration] = useState<LunchClass[]>([]);
  const celebrationTimer = useRef<number | null>(null);
  const resetCancelButton = useRef<HTMLButtonElement | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [leaderboardResponse, activityResponse] = await Promise.all([
        fetch("/api/leaderboard", { cache: "no-store" }),
        fetch("/api/activity", { cache: "no-store" }),
      ]);
      if (leaderboardResponse.status === 401 || activityResponse.status === 401) {
        onSignedOut();
        return;
      }
      if (!leaderboardResponse.ok || !activityResponse.ok) {
        throw new Error("Could not load the teacher corner");
      }
      const leaderboard = (await leaderboardResponse.json()) as LeaderboardPayload;
      const activityPayload = (await activityResponse.json()) as { items?: ActivityItem[] };
      setClasses(leaderboard.classes ?? []);
      setBearyThresholds(normalizeBearyThresholds(leaderboard.bearyThresholds));
      setBearyProgress({
        dayStartStage: isBearyStage(leaderboard.bearyProgress?.dayStartStage)
          ? leaderboard.bearyProgress.dayStartStage
          : "baby",
        earnedStars: Number.isSafeInteger(leaderboard.bearyProgress?.earnedStars)
          && Number(leaderboard.bearyProgress.earnedStars) >= 0
          ? Number(leaderboard.bearyProgress.earnedStars)
          : 0,
        dailyDropLimit: validBearyDailyDropLimit(leaderboard.bearyProgress?.dailyDropLimit)
          ? Number(leaderboard.bearyProgress.dailyDropLimit)
          : DEFAULT_BEARY_DAILY_DROP_LIMIT,
      });
      setActivity(activityPayload.items ?? []);
      setError("");
    } catch {
      setError("The latest scores could not be loaded. Try refreshing.");
    } finally {
      setIsLoading(false);
    }
  }, [onSignedOut]);

  useEffect(() => {
    queueMicrotask(() => void loadDashboard());
  }, [loadDashboard]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadDashboard();
    };
    const interval = window.setInterval(refreshWhenVisible, 15_000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadDashboard]);

  useEffect(
    () => () => {
      if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (isConfirmingReset) resetCancelButton.current?.focus();
  }, [isConfirmingReset]);

  const todayTotal = useMemo(
    () => classes.reduce((sum, classroom) => sum + classroom.today, 0),
    [classes],
  );

  const selectedClasses = useMemo(
    () => classes.filter((classroom) => selectedIds.has(classroom.id)),
    [classes, selectedIds],
  );

  function toggleClass(id: number) {
    setMessage("");
    setError("");
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function awardStars() {
    if (selectedIds.size === 0 || isAwarding) return;
    setIsAwarding(true);
    setError("");
    const justAwarded = selectedClasses;
    try {
      const response = await fetch("/api/points", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ classIds: [...selectedIds] }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "Those stars could not be added."));
        return;
      }
      const awardPayload = (await response.json()) as { batchId?: string };
      if (!awardPayload.batchId) {
        setError("The stars were added, but this action cannot be undone from this screen.");
      }
      setLastAwardBatchId(awardPayload.batchId ?? null);
      setCelebration(justAwarded);
      setMessage(
        justAwarded.length === 1
          ? `One star for ${justAwarded[0].name}!`
          : `One star each for ${justAwarded.length} classrooms!`,
      );
      setSelectedIds(new Set());
      announceLunchStarsChange("points-awarded", justAwarded.map((classroom) => classroom.id));
      if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current);
      celebrationTimer.current = window.setTimeout(() => {
        setCelebration([]);
        celebrationTimer.current = null;
      }, 2400 + Math.min(justAwarded.length, 6) * 150);
      await loadDashboard();
    } catch {
      setError("Those stars could not be added. Please try again.");
    } finally {
      setIsAwarding(false);
    }
  }

  async function undoLastBatch() {
    if (isUndoing || !lastAwardBatchId) return;
    setIsUndoing(true);
    setError("");
    try {
      const response = await fetch("/api/points/undo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ batchId: lastAwardBatchId }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "There is nothing to undo."));
        return;
      }
      setMessage("The last group of stars was undone.");
      setLastAwardBatchId(null);
      announceLunchStarsChange("points-undone");
      await loadDashboard();
    } catch {
      setError("The last action could not be undone.");
    } finally {
      setIsUndoing(false);
    }
  }

  async function resetTodayStars() {
    if (isResetting || todayTotal === 0) return;
    const expectedTotal = todayTotal;
    setIsResetting(true);
    setError("");
    try {
      const response = await fetch("/api/points/reset-today", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedTotal }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "Today’s stars could not be reset."));
        setIsConfirmingReset(false);
        await loadDashboard();
        return;
      }
      const result = (await response.json()) as { resetCount?: number };
      if (celebrationTimer.current !== null) {
        window.clearTimeout(celebrationTimer.current);
        celebrationTimer.current = null;
      }
      setSelectedIds(new Set());
      setCelebration([]);
      setLastAwardBatchId(null);
      setIsConfirmingReset(false);
      setMessage(
        `${result.resetCount ?? expectedTotal} ${expectedTotal === 1 ? "star was" : "stars were"} reset for today.`,
      );
      announceLunchStarsChange("points-reset");
      await loadDashboard();
    } catch {
      setError("Today’s stars could not be reset. Please try again.");
    } finally {
      setIsResetting(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    onSignedOut();
  }

  return (
    <div className="teacher-dashboard">
      <header className="teacher-topbar">
        <Link className="brand brand--small" href="/">
          <span className="brand__sun" aria-hidden="true">☀</span>
          <span><strong>Lunch Stars</strong><small>Teacher corner</small></span>
        </Link>
        <div>
          <Link className="quiet-button" href="/" target="_blank">
            <span aria-hidden="true">▣</span> Open kid board
          </Link>
          <button className="text-button" type="button" onClick={signOut}>Lock teacher corner</button>
        </div>
      </header>

      <main className="teacher-content">
        <section className="teacher-intro">
          <div>
            <p className="eyebrow">Fast lunchtime scoring</p>
            <h1>Who earned a star?</h1>
            <p>Tap one or more classroom friends, then send one star to each.</p>
          </div>
          <div className="today-mini-total" aria-label={`${todayTotal} total stars today`}>
            <span aria-hidden="true">⭐</span>
            <strong>{todayTotal}</strong>
            <small>together today</small>
          </div>
        </section>

        {error ? <div className="notice notice--error" role="alert">{error}</div> : null}
        {message ? <div className="notice notice--success" role="status">{message}</div> : null}

        <section className="award-panel" aria-labelledby="award-title">
          <div className="panel-heading">
            <div>
              <span className="step-badge">1</span>
              <div>
                <h2 id="award-title">Pick classrooms</h2>
                <p>Tap again to unpick.</p>
              </div>
            </div>
            <button
              className="clear-button"
              type="button"
              onClick={() => setSelectedIds(new Set())}
              disabled={selectedIds.size === 0}
            >
              Clear picks
            </button>
          </div>

          {isLoading ? (
            <div className="teacher-loading" role="status">Gathering today’s stars…</div>
          ) : (
            <div className="teacher-class-grid">
              {classes.map((classroom) => (
                <TeacherClassCard
                  classroom={classroom}
                  selected={selectedIds.has(classroom.id)}
                  justAwarded={celebration.some((item) => item.id === classroom.id)}
                  onToggle={() => toggleClass(classroom.id)}
                  key={classroom.id}
                />
              ))}
            </div>
          )}

          <div className="award-dock">
            <div className="award-dock__selection" aria-live="polite">
              <span className="step-badge">2</span>
              <div>
                <strong>
                  {selectedIds.size === 0
                    ? "Pick a classroom"
                    : `${selectedIds.size} ${selectedIds.size === 1 ? "classroom" : "classrooms"} ready`}
                </strong>
                <span>
                  {selectedClasses.length > 0
                    ? selectedClasses.map((classroom) => classroom.mascot).join("  ")
                    : "No stars sent yet"}
                </span>
              </div>
            </div>
            <button
              className="award-button"
              type="button"
              onClick={awardStars}
              disabled={selectedIds.size === 0 || isAwarding}
            >
              <span aria-hidden="true">⭐</span>
              {isAwarding
                ? "Sending stars…"
                : selectedIds.size > 1
                  ? `Give 1 star to each`
                  : "Give 1 star"}
            </button>
          </div>
        </section>

        <section className="activity-panel" aria-labelledby="activity-title">
          <div className="panel-heading">
            <div>
              <span className="step-badge step-badge--mint" aria-hidden="true">↺</span>
              <div>
                <h2 id="activity-title">Just happened</h2>
                <p>The newest lunchtime stars.</p>
              </div>
            </div>
            <button
              className="undo-button"
              type="button"
              onClick={undoLastBatch}
              disabled={!lastAwardBatchId || isUndoing}
            >
              {isUndoing ? "Undoing…" : "Undo my last stars"}
            </button>
          </div>
          {activity.length === 0 ? (
            <div className="empty-activity"><span aria-hidden="true">🌤️</span> Today’s stars will appear here.</div>
          ) : (
            <ol className="activity-list">
              {activity.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <span className="activity-list__mascot" aria-hidden="true">
                    <ClassroomAvatar avatarKey={item.avatarKey} mascot={item.mascot} />
                  </span>
                  <span><strong>{item.className}</strong><small>earned a lunchtime star</small></span>
                  <time dateTime={item.createdAt}>{formatTime(item.createdAt)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>

        <details className="classroom-settings">
          <summary>
            <span aria-hidden="true">✏️</span>
            Classrooms
            <small>{classes.length} of {MAX_CLASSROOMS} ready</small>
          </summary>
          <div className="classroom-settings__content">
            <AddClassroomForm classes={classes} onAdded={loadDashboard} onSignedOut={onSignedOut} />
            <p>Change a label or choose a picture. Picking a portrait that is already in use swaps the two classroom pictures.</p>
            <div className="classroom-editor-list">
              {classes.map((classroom) => (
                <ClassroomEditorRow
                  classroom={classroom}
                  classes={classes}
                  onSaved={loadDashboard}
                  onSignedOut={onSignedOut}
                  key={`${classroom.id}-${classroom.name}-${classroom.avatarKey ?? "animal"}`}
                />
              ))}
            </div>
          </div>
        </details>

        <BearyStageSettings
          thresholds={bearyThresholds}
          dayStartStage={bearyProgress.dayStartStage}
          earnedStars={bearyProgress.earnedStars}
          dailyDropLimit={bearyProgress.dailyDropLimit}
          onSaved={loadDashboard}
          onSignedOut={onSignedOut}
        />

        <details className="today-reset">
          <summary>
            <span aria-hidden="true">🌙</span>
            Today’s stars
            <small>Automatic at midnight Central</small>
          </summary>
          <div className="today-reset__content">
            <div>
              <strong>No daily reset is normally needed.</strong>
              <p>Today automatically starts at zero at midnight Central Time. Week and month history stays available.</p>
            </div>
            {isConfirmingReset ? (
              <div className="today-reset__confirm" role="group" aria-label="Confirm today’s star reset">
                <strong>Reset all {todayTotal} {todayTotal === 1 ? "star" : "stars"} now?</strong>
                <p>This also removes today’s stars from the week and month totals. This cannot be undone here.</p>
                <div>
                  <button
                    className="danger-button"
                    type="button"
                    onClick={resetTodayStars}
                    disabled={isResetting}
                  >
                    {isResetting ? "Resetting…" : `Yes, reset ${todayTotal}`}
                  </button>
                  <button
                    className="quiet-button"
                    type="button"
                    onClick={() => setIsConfirmingReset(false)}
                    ref={resetCancelButton}
                  >
                    Keep stars
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="reset-today-button"
                type="button"
                onClick={() => setIsConfirmingReset(true)}
                disabled={todayTotal === 0}
              >
                {todayTotal === 0
                  ? "Today is already at zero"
                  : `Reset today’s ${todayTotal} ${todayTotal === 1 ? "star" : "stars"}`}
              </button>
            )}
          </div>
        </details>
      </main>

      {celebration.length > 0 ? (
        <div className="teacher-celebration" aria-hidden="true">
          <div
            className="teacher-celebration__scene"
            style={{
              "--teacher-catch-delay": `${900 + Math.max(celebration.length - 1, 0) * 150}ms`,
            } as React.CSSProperties}
          >
            <div className="teacher-star-rain">
              {celebration.map((classroom, index) => (
                <span
                  style={{
                    "--teacher-drop-x": `${(index - (celebration.length - 1) / 2) * 46}px`,
                    "--teacher-drop-delay": `${260 + index * 150}ms`,
                  } as React.CSSProperties}
                  key={classroom.id}
                >
                  ★
                </span>
              ))}
            </div>
            <div className="teacher-celebration__line">
              <div aria-hidden="true">
                {celebration.map((classroom) => <span key={classroom.id}>★</span>)}
              </div>
              <strong>Stars sent!</strong>
            </div>
            <div className="teacher-celebration__mascots">{celebration.map((classroom) => classroom.mascot).join(" ")}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function TeacherDashboard() {
  const [authState, setAuthState] = useState<AuthState>("checking");

  const checkSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      if (!response.ok) {
        setAuthState("signed-out");
        return;
      }
      const payload = (await response.json()) as { authenticated?: boolean };
      setAuthState(payload.authenticated ? "signed-in" : "signed-out");
    } catch {
      setAuthState("signed-out");
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void checkSession());
  }, [checkSession]);

  if (authState === "checking") {
    return (
      <main className="teacher-gate">
        <div className="teacher-loading teacher-loading--card" role="status">Opening the teacher corner…</div>
      </main>
    );
  }

  if (authState === "signed-out") {
    return (
      <main className="teacher-gate">
        <Link className="back-link" href="/"><span aria-hidden="true">←</span> Back to the kid board</Link>
        <LoginCard onSignedIn={() => setAuthState("signed-in")} />
      </main>
    );
  }

  return <Dashboard onSignedOut={() => setAuthState("signed-out")} />;
}
