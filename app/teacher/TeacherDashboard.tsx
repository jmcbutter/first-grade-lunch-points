"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type LeaderboardPayload,
  type LunchClass,
} from "../lunch-stars-types";
import { announceLunchStarsChange } from "../lunch-stars-live";
import {
  CLASSROOM_VISUAL_PRESETS,
  MAX_CLASSROOMS_PER_GROUP,
  classroomAccentColor,
} from "../classroom-visuals";
import { ClassroomAvatar } from "../ClassroomAvatar";
import { prepareClassroomAvatar } from "../prepare-classroom-avatar";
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
import {
  DEFAULT_SWOLE_BEARY,
  normalizeSwoleBeary,
  SWOLE_BEARIES,
  type SwoleBearyName,
} from "../swole-poses";
import {
  DEFAULT_SEASONAL_THEME,
  normalizeSeasonalTheme,
  SEASON_ORDER,
  seasonalTheme as seasonalThemeFor,
  seasonalThemesFor,
  swoleBeariesForTheme,
  type SeasonalThemeName,
} from "../seasonal-themes";
import { SeasonalThemePreview } from "../SeasonalDecor";
import {
  DEFAULT_LUNCH_GROUP_ID,
  isLunchGroupId,
  LUNCH_GROUPS,
  type LunchGroup,
} from "../lunch-groups";
import { announceAppAuthChange, lockLunchStars } from "../app-auth";

async function getErrorMessage(response: Response, fallback: string) {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? fallback;
  } catch {
    return fallback;
  }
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
        <ClassroomAvatar avatarId={classroom.avatarId} mascot={classroom.mascot} />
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
  onSaved,
  onSignedOut,
}: {
  classroom: LunchClass;
  onSaved: () => Promise<void>;
  onSignedOut: () => void;
}) {
  const [name, setName] = useState(classroom.name);
  const [avatarId, setAvatarId] = useState<string | null>(classroom.avatarId ?? null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const deleteCancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const isBusy = isSaving || isUploading || isDeleting;

  const normalized = name.trim().replace(/\s+/g, " ");
  const hasNameChanges = Boolean(normalized) && normalized !== classroom.name;

  useEffect(() => {
    if (isConfirmingDelete) deleteCancelButtonRef.current?.focus();
  }, [isConfirmingDelete]);

  async function saveChange(update: { name: string }) {
    if (isSaving) return false;
    setIsSaving(true);
    setStatus("");
    setError("");
    try {
      const response = await fetch(`/api/classes/${classroom.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(update),
      });
      if (response.status === 401) {
        onSignedOut();
        return false;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "Could not save that classroom."));
        return false;
      }
      const result = (await response.json()) as { updatedClassIds?: number[] };
      announceLunchStarsChange(
        "class-updated",
        result.updatedClassIds ?? [classroom.id],
      );
      await onSaved();
      setStatus("Saved.");
      window.setTimeout(() => setStatus(""), 1800);
      return true;
    } catch {
      setError("Could not save that classroom.");
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function saveName() {
    if (!name.trim()) {
      setName(classroom.name);
      setError("A classroom label is required.");
      return;
    }
    if (!hasNameChanges) {
      setName(classroom.name);
      return;
    }
    const saved = await saveChange({ name: normalized });
    if (saved) setName(normalized);
  }

  async function uploadAvatar(file: File | undefined) {
    if (!file || isBusy) return;
    setIsUploading(true);
    setStatus("");
    setError("");
    try {
      const avatar = await prepareClassroomAvatar(file);
      const form = new FormData();
      form.set("avatar", avatar, "classroom-avatar.webp");
      const response = await fetch(`/api/classes/${classroom.id}/avatar`, {
        method: "POST",
        body: form,
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "Could not upload that avatar."));
        return;
      }
      const result = (await response.json()) as {
        avatar?: { id: string };
        updatedClassIds?: number[];
      };
      if (!result.avatar?.id) {
        setError("The uploaded avatar could not be loaded.");
        return;
      }
      setAvatarId(result.avatar.id);
      announceLunchStarsChange(
        "class-updated",
        result.updatedClassIds ?? [classroom.id],
      );
      await onSaved();
      setStatus("Avatar changed.");
      window.setTimeout(() => setStatus(""), 1800);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Could not upload that avatar.",
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function deleteClassroom() {
    if (isDeleting) return;
    setIsDeleting(true);
    setStatus("");
    setError("");
    try {
      const response = await fetch(`/api/classes/${classroom.id}`, {
        method: "DELETE",
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "Could not remove that classroom."));
        return;
      }
      const result = (await response.json()) as { updatedClassIds?: number[] };
      announceLunchStarsChange(
        "class-deleted",
        result.updatedClassIds ?? [classroom.id],
      );
      await onSaved();
    } catch {
      setError("Could not remove that classroom.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <form
      className="classroom-editor"
      style={{ "--class-color": classroomAccentColor(classroom.id) } as React.CSSProperties}
      onSubmit={(event) => {
        event.preventDefault();
        void saveName();
      }}
    >
      <div className="classroom-avatar-menu">
        <button
          className={`classroom-editor__preview shape-${classroom.shape ?? "circle"}`}
          type="button"
          aria-label={`${isUploading ? "Uploading" : "Change"} avatar for ${classroom.name}`}
          disabled={isBusy}
          onClick={() => avatarInputRef.current?.click()}
        >
          <ClassroomAvatar avatarId={avatarId} mascot={classroom.mascot} />
        </button>
        <input
          className="classroom-editor__avatar-input"
          ref={avatarInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={isBusy}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void uploadAvatar(file);
          }}
        />
      </div>
      <label className="classroom-editor__name" htmlFor={`class-name-${classroom.id}`}>
        <span className="sr-only">Classroom label</span>
        <input
          id={`class-name-${classroom.id}`}
          value={name}
          maxLength={40}
          disabled={isBusy}
          aria-invalid={Boolean(error)}
          onChange={(event) => {
            setName(event.target.value);
            setStatus("");
            setError("");
          }}
          onBlur={() => void saveName()}
        />
      </label>
      <button
        className="classroom-editor__delete"
        type="button"
        aria-label={`Remove ${classroom.name}`}
        disabled={isBusy}
        onClick={() => {
          setIsConfirmingDelete(true);
          setStatus("");
          setError("");
        }}
      >
        Remove
      </button>
      {isConfirmingDelete ? (
        <div
          className="classroom-editor__delete-confirm"
          role="group"
          aria-label={`Confirm removal of ${classroom.name}`}
        >
          <p>
            Remove <strong>{classroom.name}</strong>? Past star records stay saved,
            but this classroom and its stars leave the active boards.
          </p>
          <div>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setIsConfirmingDelete(false)}
              ref={deleteCancelButtonRef}
            >
              Keep classroom
            </button>
            <button
              className="classroom-editor__delete-confirm-button"
              type="button"
              disabled={isDeleting}
              onClick={() => void deleteClassroom()}
            >
              {isDeleting ? "Removing…" : "Yes, remove"}
            </button>
          </div>
        </div>
      ) : null}
      <span className="sr-only" role="status">
        {isUploading
          ? "Preparing and uploading avatar."
          : isSaving
            ? "Saving classroom."
            : isDeleting
              ? "Removing classroom."
              : status}
      </span>
      {error ? <p className="classroom-editor__error" role="alert">{error}</p> : null}
    </form>
  );
}

function nextClassroomName(classes: LunchClass[]) {
  const usedNames = new Set(classes.map((classroom) => classroom.name.toLocaleLowerCase("en-US")));
  if (!usedNames.has("new classroom")) return "New classroom";
  for (let suffix = 2; suffix <= MAX_CLASSROOMS_PER_GROUP + 1; suffix += 1) {
    const candidate = `New classroom ${suffix}`;
    if (!usedNames.has(candidate.toLocaleLowerCase("en-US"))) return candidate;
  }
  return `New classroom ${classes.length + 1}`;
}

function AddClassroomButton({
  classes,
  onAdded,
  onSignedOut,
}: {
  classes: LunchClass[];
  onAdded: (classroomId?: number) => Promise<void>;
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
  const [error, setError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const isAtLimit = classes.length >= MAX_CLASSROOMS_PER_GROUP;
  const selectedMascot = availablePresets[0]?.mascot ?? "";

  async function addClassroom() {
    if (!selectedMascot || isAdding || isAtLimit) return;
    const name = nextClassroomName(classes);
    setIsAdding(true);
    setError("");
    try {
      const response = await fetch("/api/classes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, mascot: selectedMascot }),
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
      await onAdded(createdId);
    } catch {
      setError("Could not add that classroom. Please try again.");
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <div className="add-classroom-action">
      <button
        type="button"
        disabled={isAdding || isAtLimit || !selectedMascot}
        onClick={() => void addClassroom()}
      >
        <span aria-hidden="true">＋</span>
        {isAdding
          ? "Adding classroom…"
          : isAtLimit || !selectedMascot
            ? `All ${MAX_CLASSROOMS_PER_GROUP} classrooms added`
            : "Add classroom"}
      </button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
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

function SeasonalThemeSettings({
  seasonalTheme,
  onSaved,
  onSignedOut,
}: {
  seasonalTheme: SeasonalThemeName;
  onSaved: () => Promise<void>;
  onSignedOut: () => void;
}) {
  const [draft, setDraft] = useState<SeasonalThemeName>(seasonalTheme);
  const [status, setStatus] = useState("");
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const saved = seasonalThemeFor(seasonalTheme);
  const hasChanges = draft !== seasonalTheme;

  function resetDraft() {
    setDraft(seasonalTheme);
    setStatus("");
    setSaveError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasChanges || isSaving) return;
    setIsSaving(true);
    setStatus("");
    setSaveError("");
    try {
      const response = await fetch("/api/settings/theme", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ seasonalTheme: draft }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setSaveError(await getErrorMessage(response, "The board theme could not be saved."));
        return;
      }
      const result = (await response.json()) as {
        seasonalTheme?: unknown;
        swoleBeary?: unknown;
      };
      const savedTheme = normalizeSeasonalTheme(result.seasonalTheme ?? draft);
      const savedBeary = SWOLE_BEARIES[normalizeSwoleBeary(result.swoleBeary)];
      setDraft(savedTheme);
      setStatus(
        `Saved! The board is wearing ${seasonalThemeFor(savedTheme).label}, with ${savedBeary.label}.`,
      );
      announceLunchStarsChange("seasonal-theme-updated");
      await onSaved();
    } catch {
      setSaveError("The board theme could not be saved. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <details
      className="season-settings"
      onToggle={(event) => {
        if (event.currentTarget.open) resetDraft();
      }}
    >
      <summary>
        <span aria-hidden="true">🍂</span>
        Board theme
        <small>Now showing: {saved.label}</small>
      </summary>
      <form className="season-settings__content" onSubmit={save}>
        <p>
          Pick the season the kid board wears. A season brings its own sky,
          its own scenery and the Swole Bearies that belong to it — classroom
          cards, stars and every number stay exactly the same. Changing season
          also dresses Beary for it; you can pick a different costume
          afterwards under <strong>Beary’s stages</strong>. The projected board
          switches within a couple of seconds of saving.
        </p>

        {SEASON_ORDER.map((season) => (
          <fieldset className="season-group" key={season.id}>
            <legend>{season.label}</legend>
            <div className="season-group__grid">
              {seasonalThemesFor(season.id).map((theme) => (
                <label
                  className={`season-theme-card${draft === theme.name ? " is-current" : ""}`}
                  key={theme.name}
                >
                  <input
                    type="radio"
                    name="seasonalTheme"
                    value={theme.name}
                    checked={draft === theme.name}
                    onChange={() => {
                      setDraft(theme.name);
                      setStatus("");
                      setSaveError("");
                    }}
                  />
                  <SeasonalThemePreview theme={theme.name} />
                  <strong>{theme.label}</strong>
                  <span className="season-theme-card__beary">
                    <Image
                      src={SWOLE_BEARIES[theme.featuredSwoleBeary].portrait.src}
                      width={52}
                      height={60}
                      alt=""
                      unoptimized
                    />
                    {SWOLE_BEARIES[theme.featuredSwoleBeary].label.replace(" Swole Beary", "")} Beary
                  </span>
                  <small>{theme.description}</small>
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <div className="season-settings__actions">
          <div aria-live="polite">
            {saveError ? <p className="form-error" role="alert">{saveError}</p> : null}
            {status ? <p className="form-success" role="status">{status}</p> : null}
          </div>
          <button className="quiet-button" type="button" onClick={resetDraft} disabled={!hasChanges || isSaving}>
            Put back saved theme
          </button>
          <button className="season-settings__save" type="submit" disabled={!hasChanges || isSaving}>
            {isSaving ? "Saving…" : "Save board theme"}
          </button>
        </div>
      </form>
    </details>
  );
}

function BearyStageSettings({
  thresholds,
  dayStartStage,
  earnedStars,
  dailyDropLimit,
  swoleBeary,
  seasonalTheme,
  onSaved,
  onSignedOut,
}: {
  thresholds: BearyThresholds;
  dayStartStage: BearyStage;
  earnedStars: number;
  dailyDropLimit: number;
  swoleBeary: SwoleBearyName;
  seasonalTheme: SeasonalThemeName;
  onSaved: () => Promise<void>;
  onSignedOut: () => void;
}) {
  const season = seasonalThemeFor(seasonalTheme);
  const seasonSwoleBearies = swoleBeariesForTheme(seasonalTheme);
  const [draft, setDraft] = useState<Record<keyof BearyThresholds, string>>({
    toddler: String(thresholds.toddler),
    kid: String(thresholds.kid),
    teen: String(thresholds.teen),
    adult: String(thresholds.adult),
    swole: String(thresholds.swole),
  });
  const [dailyDropDraft, setDailyDropDraft] = useState(String(dailyDropLimit));
  const [swoleBearyDraft, setSwoleBearyDraft] = useState<SwoleBearyName>(swoleBeary);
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
  ) && dailyDropDraft === String(dailyDropLimit)
    && swoleBearyDraft === swoleBeary;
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
    setSwoleBearyDraft(swoleBeary);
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
          swoleBeary: swoleBearyDraft,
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
        swoleBeary?: unknown;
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
      setSwoleBearyDraft(normalizeSwoleBeary(result.swoleBeary ?? swoleBearyDraft));
      setStatus("Saved! Beary’s growing, daily stage goals and Swole costume are ready.");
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

        <fieldset className="swole-beary-picker">
          <legend>
            <strong>Which Swole Beary shows up?</strong>
            <small>
              Swole is the last stage. Each one has its own celebration, and the
              board switches as soon as you save.
              {season.season === "everyday"
                ? " Every costume is available all year."
                : ` These are the ones ${season.label} brings.`}
            </small>
          </legend>
          <div className="swole-beary-picker__grid">
            {seasonSwoleBearies.map((name) => {
              const option = SWOLE_BEARIES[name];
              return (
                <label
                  className={`swole-beary-card${swoleBearyDraft === name ? " is-current" : ""}`}
                  key={name}
                >
                  <input
                    type="radio"
                    name="swoleBeary"
                    value={name}
                    checked={swoleBearyDraft === name}
                    onChange={() => {
                      setSwoleBearyDraft(name);
                      setStatus("");
                      setSaveError("");
                    }}
                  />
                  <Image
                    src={option.portrait.src}
                    width={150}
                    height={187}
                    alt=""
                    unoptimized
                  />
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </label>
              );
            })}
          </div>
        </fieldset>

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
  const [lunchGroups, setLunchGroups] = useState<LunchGroup[]>(
    LUNCH_GROUPS.map((group) => ({ ...group })),
  );
  const [activeLunchGroupId, setActiveLunchGroupId] = useState<number>(
    DEFAULT_LUNCH_GROUP_ID,
  );
  const [bearyThresholds, setBearyThresholds] = useState<BearyThresholds>({
    ...DEFAULT_BEARY_THRESHOLDS,
  });
  const [bearyProgress, setBearyProgress] = useState<LeaderboardPayload["bearyProgress"]>({
    dayStartStage: "baby",
    earnedStars: 0,
    dailyDropLimit: DEFAULT_BEARY_DAILY_DROP_LIMIT,
  });
  const [swoleBeary, setSwoleBeary] = useState<SwoleBearyName>(DEFAULT_SWOLE_BEARY);
  const [seasonalTheme, setSeasonalTheme] = useState<SeasonalThemeName>(
    DEFAULT_SEASONAL_THEME,
  );
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isAwarding, setIsAwarding] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [isEndingLunch, setIsEndingLunch] = useState(false);
  const [isConfirmingEndLunch, setIsConfirmingEndLunch] = useState(false);
  const [isSwitchingLunchGroup, setIsSwitchingLunchGroup] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);
  const [isConfirmingAllReset, setIsConfirmingAllReset] = useState(false);
  const [lastAwardBatchId, setLastAwardBatchId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [celebration, setCelebration] = useState<LunchClass[]>([]);
  const celebrationTimer = useRef<number | null>(null);
  const activeLunchGroupIdRef = useRef<number>(DEFAULT_LUNCH_GROUP_ID);
  const endLunchCancelButton = useRef<HTMLButtonElement | null>(null);
  const resetCancelButton = useRef<HTMLButtonElement | null>(null);
  const resetAllCancelButton = useRef<HTMLButtonElement | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [leaderboardResponse, lunchGroupsResponse] = await Promise.all([
        fetch("/api/leaderboard", { cache: "no-store" }),
        fetch("/api/lunch-groups", { cache: "no-store" }),
      ]);
      if (
        leaderboardResponse.status === 401
        || lunchGroupsResponse.status === 401
      ) {
        onSignedOut();
        return;
      }
      if (!leaderboardResponse.ok || !lunchGroupsResponse.ok) {
        throw new Error("Could not load the teacher corner");
      }
      const leaderboard = (await leaderboardResponse.json()) as LeaderboardPayload;
      const lunchGroupSetup = (await lunchGroupsResponse.json()) as {
        activeLunchGroupId?: number;
        lunchGroups?: LunchGroup[];
      };
      const activeClasses = leaderboard.classes ?? [];
      setClasses(activeClasses);
      setLunchGroups(
        Array.isArray(lunchGroupSetup.lunchGroups)
          ? lunchGroupSetup.lunchGroups
          : LUNCH_GROUPS.map((group) => ({ ...group })),
      );
      const reportedActiveGroupId = leaderboard.activeLunchGroupId
        ?? lunchGroupSetup.activeLunchGroupId;
      const nextActiveGroupId = isLunchGroupId(reportedActiveGroupId)
        ? reportedActiveGroupId
        : DEFAULT_LUNCH_GROUP_ID;
      if (activeLunchGroupIdRef.current !== nextActiveGroupId) {
        setSelectedIds(new Set());
        setCelebration([]);
        setLastAwardBatchId(null);
        setIsConfirmingEndLunch(false);
        setIsConfirmingReset(false);
      } else {
        const activeClassIds = new Set(activeClasses.map((classroom) => classroom.id));
        setSelectedIds((current) => new Set(
          [...current].filter((classId) => activeClassIds.has(classId)),
        ));
      }
      activeLunchGroupIdRef.current = nextActiveGroupId;
      setActiveLunchGroupId(nextActiveGroupId);
      setBearyThresholds(normalizeBearyThresholds(leaderboard.bearyThresholds));
      setSwoleBeary(normalizeSwoleBeary(leaderboard.swoleBeary));
      setSeasonalTheme(normalizeSeasonalTheme(leaderboard.seasonalTheme));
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
    if (isConfirmingEndLunch) endLunchCancelButton.current?.focus();
  }, [isConfirmingEndLunch]);

  useEffect(() => {
    if (isConfirmingReset) resetCancelButton.current?.focus();
  }, [isConfirmingReset]);

  useEffect(() => {
    if (isConfirmingAllReset) resetAllCancelButton.current?.focus();
  }, [isConfirmingAllReset]);

  const todayTotal = useMemo(
    () => classes.reduce((sum, classroom) => sum + classroom.today, 0),
    [classes],
  );

  const selectedClasses = useMemo(
    () => classes.filter((classroom) => selectedIds.has(classroom.id)),
    [classes, selectedIds],
  );

  const activeLunchGroup = lunchGroups.find(
    (group) => group.id === activeLunchGroupId,
  ) ?? LUNCH_GROUPS[0];
  const activeSeason = seasonalThemeFor(seasonalTheme);

  async function switchLunchGroup(lunchGroupId: LunchGroup["id"]) {
    if (isSwitchingLunchGroup || lunchGroupId === activeLunchGroupId) return;
    setIsSwitchingLunchGroup(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/lunch-groups", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ activeLunchGroupId: lunchGroupId }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "That lunch group could not be opened."));
        return;
      }
      setSelectedIds(new Set());
      setCelebration([]);
      setLastAwardBatchId(null);
      setIsConfirmingEndLunch(false);
      setIsConfirmingReset(false);
      setActiveLunchGroupId(lunchGroupId);
      announceLunchStarsChange("lunch-group-changed");
      await loadDashboard();
    } catch {
      setError("That lunch group could not be opened. Please try again.");
    } finally {
      setIsSwitchingLunchGroup(false);
    }
  }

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
          : "",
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
    if (isResetting || isResettingAll || todayTotal === 0) return;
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

  async function resetEveryStar() {
    if (isResettingAll || isResetting) return;
    setIsResettingAll(true);
    setError("");
    try {
      const response = await fetch("/api/points/reset-all", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmation: "RESET ALL STARS" }),
      });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "All stars could not be reset."));
        setIsConfirmingAllReset(false);
        await loadDashboard();
        return;
      }
      if (celebrationTimer.current !== null) {
        window.clearTimeout(celebrationTimer.current);
        celebrationTimer.current = null;
      }
      setSelectedIds(new Set());
      setCelebration([]);
      setLastAwardBatchId(null);
      setIsConfirmingReset(false);
      setIsConfirmingAllReset(false);
      setMessage("All stars were reset. Beary is back to Baby Beary.");
      announceLunchStarsChange("points-reset");
      await loadDashboard();
    } catch {
      setError("All stars could not be reset. Please try again.");
    } finally {
      setIsResettingAll(false);
    }
  }

  async function endLunch() {
    if (isEndingLunch || todayTotal === 0) return;
    setIsEndingLunch(true);
    setError("");
    try {
      const response = await fetch("/api/lunch/end", { method: "POST" });
      if (response.status === 401) {
        onSignedOut();
        return;
      }
      if (!response.ok) {
        setError(await getErrorMessage(response, "The End Lunch celebration could not start."));
        await loadDashboard();
        return;
      }
      const result = (await response.json()) as {
        ceremony?: LeaderboardPayload["lunchCeremony"];
      };
      const winnerIds = result.ceremony?.winnerClassIds ?? [];
      const winnerNames = classes
        .filter((classroom) => winnerIds.includes(classroom.id))
        .map((classroom) => classroom.name);
      announceLunchStarsChange("lunch-ended", winnerIds);
      setIsConfirmingEndLunch(false);
      setMessage(
        winnerNames.length > 0
          ? `End Lunch started for ${winnerNames.join(" and ")}!`
          : "End Lunch started on the kid board!",
      );
    } catch {
      setError("The End Lunch celebration could not start. Please try again.");
    } finally {
      setIsEndingLunch(false);
    }
  }

  async function signOut() {
    if (await lockLunchStars()) {
      return;
    }
    setError("Lunch Stars could not be locked. Please try again.");
  }

  return (
    <div
      className="teacher-dashboard"
      data-seasonal-theme={activeSeason.name}
      data-season={activeSeason.season}
    >
      <header className="teacher-topbar">
        <Link className="brand brand--small" href="/">
          <span><strong>Lunch Stars</strong><small>Teacher corner</small></span>
        </Link>
        <div>
          <Link className="quiet-button" href="/" target="_blank">
            <span aria-hidden="true">▣</span> Open kid board
          </Link>
          <button className="text-button" type="button" onClick={signOut}>Lock Lunch Stars</button>
        </div>
      </header>

      <main className="teacher-content">
        <section className="lunch-group-switcher" aria-labelledby="lunch-group-title">
          <div>
            <p className="eyebrow">Now scoring</p>
            <h2 id="lunch-group-title">{activeLunchGroup.name}</h2>
            <p>The kid board follows this selection automatically.</p>
          </div>
          <div className="lunch-group-switcher__choices" role="group" aria-label="Choose the active lunch group">
            {lunchGroups.map((group) => (
              <button
                className={group.id === activeLunchGroupId ? "is-active" : ""}
                type="button"
                aria-pressed={group.id === activeLunchGroupId}
                disabled={isSwitchingLunchGroup}
                onClick={() => void switchLunchGroup(group.id)}
                key={group.id}
              >
                {group.name}
              </button>
            ))}
          </div>
        </section>

        {error ? <div className="notice notice--error" role="alert">{error}</div> : null}
        {message ? <div className="notice notice--success" role="status">{message}</div> : null}

        <section className="award-panel" aria-label={`Give stars to ${activeLunchGroup.name} classrooms`}>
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
                  key={`${classroom.id}-${classroom.name}-${classroom.avatarId ?? "animal"}`}
                />
              ))}
              {classes.length === 0 ? (
                <p className="teacher-class-grid__empty">
                  No classrooms are set up for {activeLunchGroup.name} yet. Add one below.
                </p>
              ) : null}
            </div>
          )}

          <div className="award-dock">
            {selectedClasses.length > 0 ? (
              <div
                className="award-dock__picks"
                role="group"
                aria-label="Selected classrooms"
              >
                {selectedClasses.map((classroom) => (
                  <span
                    role="img"
                    aria-label={`${classroom.name} selected`}
                    title={classroom.name}
                    style={{ "--class-color": classroomAccentColor(classroom.id) } as React.CSSProperties}
                    key={classroom.id}
                  >
                    <span className={`shape-${classroom.shape ?? "circle"}`} aria-hidden="true">
                      <ClassroomAvatar avatarId={classroom.avatarId} mascot={classroom.mascot} />
                    </span>
                  </span>
                ))}
              </div>
            ) : null}
            <div className="award-dock__actions">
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
              <button
                className="end-lunch-button"
                type="button"
                onClick={() => setIsConfirmingEndLunch(true)}
                disabled={todayTotal === 0 || isEndingLunch}
              >
                <span aria-hidden="true">🏁</span>
                {isEndingLunch ? "Starting finale…" : "End Lunch"}
              </button>
            </div>
            {isConfirmingEndLunch ? (
              <div
                className="award-dock__confirm"
                role="group"
                aria-label="Confirm End Lunch"
              >
                <strong>Ready to end lunch?</strong>
                <p>This starts the winner celebration on the kid board.</p>
                <div>
                  <button
                    className="end-lunch-cancel-button"
                    type="button"
                    onClick={() => setIsConfirmingEndLunch(false)}
                    ref={endLunchCancelButton}
                  >
                    Not yet
                  </button>
                  <button
                    className="end-lunch-confirm-button"
                    type="button"
                    onClick={endLunch}
                    disabled={isEndingLunch}
                  >
                    {isEndingLunch ? "Starting finale…" : "Yes, End Lunch"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="award-panel__utility-actions">
            <button
              className="undo-button"
              type="button"
              onClick={undoLastBatch}
              disabled={!lastAwardBatchId || isUndoing}
            >
              {isUndoing ? "Undoing…" : "Undo my last stars"}
            </button>
          </div>
        </section>

        <details className="classroom-settings">
          <summary>
            <span aria-hidden="true">✏️</span>
            Classrooms
            <small>{activeLunchGroup.name} · {classes.length} ready</small>
          </summary>
          <div className="classroom-settings__content">
            <p>Add, edit, or remove classrooms in {activeLunchGroup.name}. Click a classroom avatar to upload its replacement.</p>
            <div className="classroom-editor-list">
              {classes.map((classroom) => (
                <ClassroomEditorRow
                  classroom={classroom}
                  onSaved={loadDashboard}
                  onSignedOut={onSignedOut}
                  key={`${classroom.id}-${classroom.avatarId ?? "animal"}`}
                />
              ))}
            </div>
            <AddClassroomButton
              classes={classes}
              onAdded={async () => {
                await loadDashboard();
              }}
              onSignedOut={onSignedOut}
            />
          </div>
        </details>

        <SeasonalThemeSettings
          seasonalTheme={seasonalTheme}
          onSaved={loadDashboard}
          onSignedOut={onSignedOut}
        />

        <BearyStageSettings
          thresholds={bearyThresholds}
          dayStartStage={bearyProgress.dayStartStage}
          earnedStars={bearyProgress.earnedStars}
          dailyDropLimit={bearyProgress.dailyDropLimit}
          swoleBeary={swoleBeary}
          seasonalTheme={seasonalTheme}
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
              <p>Today automatically starts at zero at midnight Central Time. This week’s total stays available.</p>
            </div>
            {isConfirmingReset ? (
              <div className="today-reset__confirm" role="group" aria-label="Confirm today’s star reset">
                <strong>Reset all {todayTotal} {todayTotal === 1 ? "star" : "stars"} for {activeLunchGroup.name} now?</strong>
                <p>This removes this group’s stars from today and this week. Other lunch groups are not affected.</p>
                <div>
                  <button
                    className="danger-button"
                    type="button"
                    onClick={resetTodayStars}
                    disabled={isResetting || isResettingAll}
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
                disabled={todayTotal === 0 || isResettingAll}
              >
                {todayTotal === 0
                  ? "Today is already at zero"
                  : `Reset today’s ${todayTotal} ${todayTotal === 1 ? "star" : "stars"}`}
              </button>
            )}
          </div>
        </details>

        <details className="today-reset all-stars-reset">
          <summary>
            <span aria-hidden="true">⚠️</span>
            All stars
            <small>Clear every score and reset Beary</small>
          </summary>
          <div className="today-reset__content">
            <div>
              <strong>Start Lunch Stars over completely.</strong>
              <p>This clears every classroom’s today, this week, and earlier totals. Classroom setup and Beary’s goals stay saved.</p>
            </div>
            {isConfirmingAllReset ? (
              <div className="today-reset__confirm" role="group" aria-label="Confirm all-star reset">
                <strong>Reset every recorded star and return Beary to Baby Beary?</strong>
                <p>This affects every classroom and cannot be undone here.</p>
                <div>
                  <button
                    className="danger-button"
                    type="button"
                    onClick={resetEveryStar}
                    disabled={isResettingAll || isResetting}
                  >
                    {isResettingAll ? "Resetting everything…" : "Yes, reset everything"}
                  </button>
                  <button
                    className="quiet-button"
                    type="button"
                    onClick={() => setIsConfirmingAllReset(false)}
                    ref={resetAllCancelButton}
                  >
                    Keep stars
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="reset-today-button"
                type="button"
                onClick={() => setIsConfirmingAllReset(true)}
                disabled={isResetting || isResettingAll}
              >
                Reset all stars
              </button>
            )}
          </div>
        </details>

        <div className="teacher-day-total">
          <div className="today-mini-total" aria-label={`${todayTotal} total stars today`}>
            <span aria-hidden="true">⭐</span>
            <strong>{todayTotal}</strong>
            <small>together today</small>
          </div>
        </div>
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
            <div className="teacher-celebration__mascots">
              {celebration.map((classroom) => (
                <span
                  className={`shape-${classroom.shape ?? "circle"}`}
                  style={{ "--class-color": classroomAccentColor(classroom.id) } as React.CSSProperties}
                  key={classroom.id}
                >
                  <ClassroomAvatar avatarId={classroom.avatarId} mascot={classroom.mascot} />
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function TeacherDashboard() {
  return <Dashboard onSignedOut={announceAppAuthChange} />;
}
