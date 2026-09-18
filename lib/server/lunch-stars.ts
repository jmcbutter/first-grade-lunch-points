import {
  CLASSROOM_VISUAL_PRESETS,
  MAX_CLASSROOMS_PER_GROUP,
} from "@/app/classroom-visuals";
import {
  BEARY_THRESHOLD_KEYS,
  DEFAULT_BEARY_DAILY_DROP_LIMIT,
  DEFAULT_BEARY_THRESHOLDS,
  validBearyDailyDropLimit,
  type BearyThresholds,
} from "@/app/beary-thresholds";
import {
  bearyStageAfterCompletedDay,
  bearyStageProgressFrom,
  isBearyStage,
  type BearyStage,
} from "@/app/beary-stages";
import {
  DEFAULT_SWOLE_BEARY,
  isSwoleBeary,
  normalizeSwoleBeary,
  SWOLE_BEARY_ORDER,
  type SwoleBearyName,
} from "@/app/swole-poses";
import {
  isSeasonalTheme,
  normalizeSeasonalTheme,
  resolvedSwoleBeary,
  SEASONAL_THEME_ORDER,
  SEASONAL_THEMES,
  type SeasonalThemeName,
} from "@/app/seasonal-themes";
import {
  LUNCH_CEREMONY_QUESTION_MS,
  LUNCH_CEREMONY_WINNERS_MS,
} from "@/app/lunch-end-timing";
import {
  DEFAULT_LUNCH_GROUP_ID,
  isLunchGroupId,
  LUNCH_GROUPS,
} from "@/app/lunch-groups";

import { ApiError } from "./api";
import {
  leaderboardWindow,
  type LeaderboardWindow,
  type ScoreBucket,
} from "./chicago-time";
import {
  ensureDatabase,
  prepare,
  queryAll,
  queryOne,
  type SqlValue,
} from "./database";

interface ClassRow {
  id: number;
  name: string;
  mascot: string;
  lunchGroupId: number;
  avatarId: string | null;
  color: string;
  shape: string;
}

interface AggregateRow extends Record<string, SqlValue> {
  classId: number;
}

interface UpdatedClassRow extends ClassRow {
  updatedAt: string;
}

interface CreatedClassRow extends ClassRow {
  sortOrder: number;
}

interface BearySettingsRow {
  toddler: number;
  kid: number;
  teen: number;
  adult: number;
  swole: number;
  dailyDropLimit: number;
  swoleBeary: string;
  updatedAt?: string;
}

interface ThemeSettingsRow {
  seasonalTheme: string;
  updatedAt?: string;
}

interface BearyStateRow {
  stage: string;
  dayStart: string;
  dayEnd: string;
  updatedAt: string;
}

interface LunchCeremonyRow {
  lunchGroupId: number;
  triggeredAt: string;
  revealAt: string;
  endsAt: string;
  winnerClassIds: string;
}

type LunchStarsDatabase = Awaited<ReturnType<typeof ensureDatabase>>;

export { MAX_CLASSROOMS_PER_GROUP } from "@/app/classroom-visuals";

function count(value: SqlValue | undefined) {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
}

export function validLunchGroupId(value: unknown) {
  const id = typeof value === "string" && /^\d+$/u.test(value)
    ? Number(value)
    : value;
  if (!isLunchGroupId(id)) {
    throw new ApiError(400, "Choose Kindergarten, 1st Grade, or 2nd Grade.");
  }
  return id;
}

async function activeLunchGroupId(db: LunchStarsDatabase) {
  const row = await queryOne<{ activeLunchGroupId: number }>(
    db,
    `SELECT active_lunch_group_id AS activeLunchGroupId
     FROM lunch_group_state
     WHERE id = 1`,
  );
  const id = Number(row?.activeLunchGroupId ?? DEFAULT_LUNCH_GROUP_ID);
  return isLunchGroupId(id) ? id : DEFAULT_LUNCH_GROUP_ID;
}

export async function getLunchGroupSetup() {
  const db = await ensureDatabase();
  const [activeId, classrooms] = await Promise.all([
    activeLunchGroupId(db),
    queryAll<ClassRow>(
      db,
      `SELECT id, name, mascot, lunch_group_id AS lunchGroupId,
              avatar_id AS avatarId, color, shape
       FROM classes
       WHERE archived_at IS NULL
       ORDER BY sort_order, id`,
    ),
  ]);

  return {
    lunchGroups: LUNCH_GROUPS.map((group) => ({ ...group })),
    activeLunchGroupId: activeId,
    classes: classrooms.map((classroom) => ({
      ...classroom,
      id: Number(classroom.id),
      lunchGroupId: Number(classroom.lunchGroupId),
    })),
  };
}

export async function setActiveLunchGroup(lunchGroupId: number) {
  const db = await ensureDatabase();
  const updatedAt = new Date().toISOString();
  await prepare(
    db,
    `INSERT INTO lunch_group_state (id, active_lunch_group_id, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       active_lunch_group_id = excluded.active_lunch_group_id,
       updated_at = excluded.updated_at`,
    [lunchGroupId, updatedAt],
  ).run();
  return { activeLunchGroupId: lunchGroupId, updatedAt };
}

function thresholdsFromRow(row: BearySettingsRow | null): BearyThresholds {
  if (!row) return { ...DEFAULT_BEARY_THRESHOLDS };

  const thresholds = {
    toddler: Number(row.toddler),
    kid: Number(row.kid),
    teen: Number(row.teen),
    adult: Number(row.adult),
    swole: Number(row.swole),
  };
  const values = BEARY_THRESHOLD_KEYS.map((key) => thresholds[key]);
  const valuesAreValid = values.every(
    (value) => Number.isSafeInteger(value) && value >= 1 && value <= 999,
  );

  if (
    !valuesAreValid ||
    thresholds.toddler >= thresholds.kid ||
    thresholds.kid >= thresholds.teen ||
    thresholds.teen >= thresholds.adult ||
    thresholds.adult >= thresholds.swole
  ) {
    return { ...DEFAULT_BEARY_THRESHOLDS };
  }

  return thresholds;
}

function dailyDropLimitFromRow(row: BearySettingsRow | null) {
  return validBearyDailyDropLimit(row?.dailyDropLimit)
    ? Number(row?.dailyDropLimit)
    : DEFAULT_BEARY_DAILY_DROP_LIMIT;
}

function swoleBearyFromRow(row: BearySettingsRow | null): SwoleBearyName {
  return normalizeSwoleBeary(row?.swoleBeary);
}

function seasonalThemeFromRow(row: ThemeSettingsRow | null): SeasonalThemeName {
  return normalizeSeasonalTheme(row?.seasonalTheme);
}

function lunchCeremonyFromRow(row: LunchCeremonyRow | null) {
  if (!row) return null;
  try {
    const winnerClassIds = JSON.parse(row.winnerClassIds);
    if (
      !Array.isArray(winnerClassIds)
      || winnerClassIds.length === 0
      || winnerClassIds.some((id) => !Number.isSafeInteger(id) || Number(id) < 1)
    ) {
      return null;
    }
    return {
      triggeredAt: row.triggeredAt,
      revealAt: row.revealAt,
      endsAt: row.endsAt,
      winnerClassIds: winnerClassIds.map(Number),
    };
  } catch {
    return null;
  }
}

function currentBearyDay(window: LeaderboardWindow): ScoreBucket {
  return window.today;
}

async function activePointTotal(
  db: LunchStarsDatabase,
  lunchGroupId: number,
  range: ScoreBucket,
) {
  const row = await queryOne<{ total: number }>(
    db,
    `SELECT COUNT(*) AS total
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     INNER JOIN classes c ON c.id = pe.class_id
     WHERE pb.undone_at IS NULL
       AND pe.undone_at IS NULL
       AND c.lunch_group_id = ?
       AND c.archived_at IS NULL
       AND pe.created_at >= ?
       AND pe.created_at < ?`,
    [lunchGroupId, range.start, range.end],
  );
  return count(row?.total);
}

async function resolveBearyProgress(
  db: LunchStarsDatabase,
  lunchGroupId: number,
  window: LeaderboardWindow,
  schoolTotalToday: number,
  thresholds: BearyThresholds,
  dailyDropLimit: number,
) {
  const activeDay = currentBearyDay(window);
  await prepare(
    db,
    `INSERT OR IGNORE INTO beary_group_state
       (lunch_group_id, stage, day_start, day_end)
     VALUES (?, 'baby', ?, ?)`,
    [lunchGroupId, activeDay.start, activeDay.end],
  ).run();

  let state = await queryOne<BearyStateRow>(
    db,
    `SELECT stage, day_start AS dayStart, day_end AS dayEnd,
            updated_at AS updatedAt
     FROM beary_group_state
     WHERE lunch_group_id = ?`,
    [lunchGroupId],
  );
  if (!state) throw new ApiError(500, "Beary’s daily stage could not be loaded.");

  if (state.dayStart < activeDay.start) {
    const wasBackfilledAfterItsDay = state.updatedAt >= state.dayEnd;
    let nextStartStage: BearyStage = "baby";
    if (!wasBackfilledAfterItsDay) {
      const priorStartStage: BearyStage = isBearyStage(state.stage) ? state.stage : "baby";
      const priorTotal = await activePointTotal(db, lunchGroupId, {
        start: state.dayStart,
        end: state.dayEnd,
      });
      nextStartStage = bearyStageAfterCompletedDay(
        priorStartStage,
        priorTotal,
        thresholds,
        dailyDropLimit,
      );
    }
    const updatedAt = new Date().toISOString();
    await prepare(
      db,
      `UPDATE beary_group_state
       SET stage = ?, day_start = ?, day_end = ?, updated_at = ?
       WHERE lunch_group_id = ? AND day_start = ?`,
      [
        nextStartStage,
        activeDay.start,
        activeDay.end,
        updatedAt,
        lunchGroupId,
        state.dayStart,
      ],
    ).run();
    state = await queryOne<BearyStateRow>(
      db,
      `SELECT stage, day_start AS dayStart, day_end AS dayEnd,
              updated_at AS updatedAt
       FROM beary_group_state
       WHERE lunch_group_id = ?`,
      [lunchGroupId],
    );
    if (!state) throw new ApiError(500, "Beary’s daily stage could not be updated.");
  }

  const dayStartStage: BearyStage = isBearyStage(state.stage) ? state.stage : "baby";
  return bearyStageProgressFrom(dayStartStage, schoolTotalToday, thresholds);
}

export async function getLeaderboard(now = new Date()) {
  const db = await ensureDatabase();
  const lunchGroupId = await activeLunchGroupId(db);
  const window = leaderboardWindow(now);
  const buckets: Array<{ key: string; range: ScoreBucket }> = [
    { key: "today", range: window.today },
    { key: "week", range: window.week },
    { key: "month", range: window.month },
    ...window.daily.map((range, index) => ({ key: `day${index}`, range })),
    ...window.weekly.map((range, index) => ({ key: `week${index}`, range })),
  ];
  const projections = buckets
    .map(
      ({ key }) =>
        `SUM(CASE WHEN pe.created_at >= ? AND pe.created_at < ? THEN 1 ELSE 0 END) AS ${key}`,
    )
    .join(",\n");
  const bucketBindings = buckets.flatMap(({ range }) => [
    range.start,
    range.end,
  ]);

  const [classRows, aggregateRows, settingsRow, themeRow, ceremonyRow] = await Promise.all([
    queryAll<ClassRow>(
      db,
      `SELECT id, name, mascot, lunch_group_id AS lunchGroupId,
              avatar_id AS avatarId, color, shape
       FROM classes
       WHERE lunch_group_id = ?
         AND archived_at IS NULL
       ORDER BY sort_order, id`,
      [lunchGroupId],
    ),
    queryAll<AggregateRow>(
      db,
      `SELECT pe.class_id AS classId, ${projections}
       FROM point_events pe
       INNER JOIN point_batches pb ON pb.id = pe.batch_id
       INNER JOIN classes c ON c.id = pe.class_id
       WHERE pb.undone_at IS NULL
         AND pe.undone_at IS NULL
         AND c.lunch_group_id = ?
         AND c.archived_at IS NULL
         AND pe.created_at >= ?
         AND pe.created_at < ?
       GROUP BY pe.class_id`,
      [...bucketBindings, lunchGroupId, window.earliest, window.now],
    ),
    queryOne<BearySettingsRow>(
      db,
      `SELECT toddler, kid, teen_threshold AS teen, adult, swole,
              daily_drop_limit AS dailyDropLimit,
              swole_beary AS swoleBeary,
              updated_at AS updatedAt
       FROM beary_settings
      WHERE id = 1`,
    ),
    queryOne<ThemeSettingsRow>(
      db,
      `SELECT seasonal_theme AS seasonalTheme
       FROM theme_settings
       WHERE id = 1`,
    ),
    queryOne<LunchCeremonyRow>(
      db,
      `SELECT lunch_group_id AS lunchGroupId,
              triggered_at AS triggeredAt, reveal_at AS revealAt,
              ends_at AS endsAt, winner_class_ids AS winnerClassIds
       FROM lunch_ceremony
       WHERE id = 1 AND lunch_group_id = ? AND ends_at > ?`,
      [lunchGroupId, window.now],
    ),
  ]);

  const aggregatesByClass = new Map(
    aggregateRows.map((row) => [Number(row.classId), row]),
  );
  const classes = classRows.map((classroom) => {
    const totals = aggregatesByClass.get(Number(classroom.id));
    return {
      id: Number(classroom.id),
      name: classroom.name,
      mascot: classroom.mascot,
      lunchGroupId: Number(classroom.lunchGroupId),
      avatarId: classroom.avatarId,
      color: classroom.color,
      shape: classroom.shape,
      today: count(totals?.today),
      week: count(totals?.week),
      month: count(totals?.month),
      daily: window.daily.map((bucket, index) => ({
        date: bucket.date,
        label: bucket.label,
        points: count(totals?.[`day${index}`]),
      })),
      weekly: window.weekly.map((bucket, index) => ({
        label: bucket.label,
        points: count(totals?.[`week${index}`]),
      })),
    };
  });

  const schoolTotalToday = classes.reduce(
    (total, classroom) => total + classroom.today,
    0,
  );
  const bearyThresholds = thresholdsFromRow(settingsRow);
  const dailyDropLimit = dailyDropLimitFromRow(settingsRow);
  const seasonalThemeName = seasonalThemeFromRow(themeRow);
  // A costume from another season is stored but not shown: switching seasons
  // and back brings the teacher's own pick straight back.
  const swoleBeary = resolvedSwoleBeary(
    seasonalThemeName,
    swoleBearyFromRow(settingsRow),
  );
  const bearyDayProgress = await resolveBearyProgress(
    db,
    lunchGroupId,
    window,
    schoolTotalToday,
    bearyThresholds,
    dailyDropLimit,
  );
  const stateRow = await queryOne<{ updatedAt: string | null }>(
    db,
    `SELECT MAX(
       COALESCE((SELECT MAX(updated_at) FROM classes), ''),
       COALESCE((SELECT MAX(updated_at) FROM beary_settings), ''),
       COALESCE((SELECT MAX(updated_at) FROM theme_settings), ''),
       COALESCE((SELECT MAX(updated_at) FROM beary_group_state), ''),
       COALESCE((SELECT MAX(COALESCE(undone_at, created_at)) FROM point_batches), ''),
       COALESCE((SELECT MAX(COALESCE(undone_at, created_at)) FROM point_events), ''),
       COALESCE((SELECT MAX(triggered_at) FROM lunch_ceremony), ''),
       COALESCE((SELECT MAX(updated_at) FROM lunch_group_state), '')
     ) AS updatedAt`,
  );

  return {
    classes,
    lunchGroups: LUNCH_GROUPS.map((group) => ({ ...group })),
    activeLunchGroupId: lunchGroupId,
    updatedAt: stateRow?.updatedAt ?? window.now,
    schoolTotalToday,
    lunchCeremony: lunchCeremonyFromRow(ceremonyRow),
    bearyThresholds,
    swoleBeary,
    seasonalTheme: seasonalThemeName,
    bearyProgress: {
      dayStartStage: bearyDayProgress.dayStartStage,
      earnedStars: bearyDayProgress.earnedStars,
      dailyDropLimit,
    },
  };
}

export function normalizedBearyThresholds(
  body: Record<string, unknown>,
): BearyThresholds {
  const bodyKeys = Object.keys(body);
  if (
    bodyKeys.length !== BEARY_THRESHOLD_KEYS.length ||
    bodyKeys.some(
      (key) => !BEARY_THRESHOLD_KEYS.includes(key as keyof BearyThresholds),
    ) ||
    BEARY_THRESHOLD_KEYS.some(
      (key) => !Object.prototype.hasOwnProperty.call(body, key),
    )
  ) {
    throw new ApiError(
      400,
      "Provide all five Beary stage goals without extra settings.",
    );
  }

  const thresholds = Object.fromEntries(
    BEARY_THRESHOLD_KEYS.map((key) => [key, body[key]]),
  ) as Record<keyof BearyThresholds, unknown>;
  for (const key of BEARY_THRESHOLD_KEYS) {
    if (
      !Number.isSafeInteger(thresholds[key]) ||
      Number(thresholds[key]) < 1 ||
      Number(thresholds[key]) > 999
    ) {
      throw new ApiError(
        400,
        "Each Beary stage goal must be a whole number from 1 to 999.",
      );
    }
  }

  const normalized = thresholds as BearyThresholds;
  if (
    normalized.toddler >= normalized.kid ||
    normalized.kid >= normalized.teen ||
    normalized.teen >= normalized.adult ||
    normalized.adult >= normalized.swole
  ) {
    throw new ApiError(
      400,
      "Beary’s stage goals must increase from toddler to kid to teen to adult to swole.",
    );
  }

  return normalized;
}

export function normalizedBearySettings(body: Record<string, unknown>) {
  const allowedKeys = new Set<string>([
    ...BEARY_THRESHOLD_KEYS,
    "dailyDropLimit",
    "swoleBeary",
  ]);
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    throw new ApiError(400, "Beary settings contain an unsupported field.");
  }
  const thresholdBody = Object.fromEntries(
    BEARY_THRESHOLD_KEYS.map((key) => [key, body[key]]),
  );
  const thresholds = normalizedBearyThresholds(thresholdBody);
  if (
    Object.prototype.hasOwnProperty.call(body, "dailyDropLimit")
    && !validBearyDailyDropLimit(body.dailyDropLimit)
  ) {
    throw new ApiError(400, "The daily stage goal must be a whole number from 0 to 999.");
  }
  if (
    Object.prototype.hasOwnProperty.call(body, "swoleBeary")
    && !isSwoleBeary(body.swoleBeary)
  ) {
    throw new ApiError(
      400,
      `Choose a Swole Beary from ${SWOLE_BEARY_ORDER.join(", ")}.`,
    );
  }
  return {
    thresholds,
    dailyDropLimit: Object.prototype.hasOwnProperty.call(body, "dailyDropLimit")
      ? Number(body.dailyDropLimit)
      : undefined,
    swoleBeary: isSwoleBeary(body.swoleBeary) ? body.swoleBeary : undefined,
  };
}

export async function updateBearySettings({
  thresholds,
  dailyDropLimit,
  swoleBeary,
}: {
  thresholds: BearyThresholds;
  dailyDropLimit?: number;
  swoleBeary?: SwoleBearyName;
}) {
  const db = await ensureDatabase();
  const updatedAt = new Date().toISOString();
  const current = dailyDropLimit === undefined || swoleBeary === undefined
    ? await queryOne<BearySettingsRow>(
        db,
        `SELECT toddler, kid, teen_threshold AS teen, adult, swole,
                daily_drop_limit AS dailyDropLimit,
                swole_beary AS swoleBeary
         FROM beary_settings
         WHERE id = 1`,
      )
    : null;
  const savedDailyDropLimit = dailyDropLimit ?? dailyDropLimitFromRow(current);
  const savedSwoleBeary = swoleBeary
    ?? (current ? swoleBearyFromRow(current) : DEFAULT_SWOLE_BEARY);
  const row = await queryOne<BearySettingsRow>(
    db,
    `INSERT INTO beary_settings
       (id, toddler, kid, teen_threshold, adult, swole, daily_drop_limit,
        swole_beary, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       toddler = excluded.toddler,
       kid = excluded.kid,
       teen_threshold = excluded.teen_threshold,
       adult = excluded.adult,
       swole = excluded.swole,
       daily_drop_limit = excluded.daily_drop_limit,
       swole_beary = excluded.swole_beary,
       updated_at = excluded.updated_at
     RETURNING toddler, kid, teen_threshold AS teen, adult, swole,
               daily_drop_limit AS dailyDropLimit,
               swole_beary AS swoleBeary,
               updated_at AS updatedAt`,
    [
      thresholds.toddler,
      thresholds.kid,
      thresholds.teen,
      thresholds.adult,
      thresholds.swole,
      savedDailyDropLimit,
      savedSwoleBeary,
      updatedAt,
    ],
  );

  if (!row) {
    throw new ApiError(500, "Beary’s stage goals could not be saved.");
  }

  return {
    bearyThresholds: thresholdsFromRow(row),
    bearyDailyDropLimit: dailyDropLimitFromRow(row),
    swoleBeary: swoleBearyFromRow(row),
    updatedAt: row.updatedAt ?? updatedAt,
  };
}

export function normalizedThemeSettings(body: Record<string, unknown>) {
  if (Object.keys(body).some((key) => key !== "seasonalTheme")) {
    throw new ApiError(400, "Theme settings contain an unsupported field.");
  }
  if (!isSeasonalTheme(body.seasonalTheme)) {
    throw new ApiError(
      400,
      `Choose a board theme from ${SEASONAL_THEME_ORDER.join(", ")}.`,
    );
  }
  return { seasonalTheme: body.seasonalTheme };
}

export async function updateSeasonalTheme(seasonalTheme: SeasonalThemeName) {
  const db = await ensureDatabase();
  const updatedAt = new Date().toISOString();
  const previous = await queryOne<ThemeSettingsRow>(
    db,
    "SELECT seasonal_theme AS seasonalTheme FROM theme_settings WHERE id = 1",
  );
  const row = await queryOne<ThemeSettingsRow>(
    db,
    `INSERT INTO theme_settings (id, seasonal_theme, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       seasonal_theme = excluded.seasonal_theme,
       updated_at = excluded.updated_at
     RETURNING seasonal_theme AS seasonalTheme, updated_at AS updatedAt`,
    [seasonalTheme, updatedAt],
  );

  if (!row) {
    throw new ApiError(500, "The board theme could not be saved.");
  }

  const savedTheme = seasonalThemeFromRow(row);
  // Changing season dresses Beary for it, which is the point of picking one.
  // Re-saving the same theme leaves the costume alone, so a teacher who went
  // on to choose a different Beary for this season keeps it.
  const changedSeason = seasonalThemeFromRow(previous) !== savedTheme;
  const swoleBeary = changedSeason
    ? SEASONAL_THEMES[savedTheme].featuredSwoleBeary
    : null;
  if (swoleBeary) {
    await prepare(
      db,
      `UPDATE beary_settings
       SET swole_beary = ?, updated_at = ?
       WHERE id = 1`,
      [swoleBeary, updatedAt],
    ).run();
  }

  const settingsRow = await queryOne<BearySettingsRow>(
    db,
    "SELECT swole_beary AS swoleBeary FROM beary_settings WHERE id = 1",
  );

  return {
    seasonalTheme: savedTheme,
    swoleBeary: resolvedSwoleBeary(savedTheme, swoleBearyFromRow(settingsRow)),
    updatedAt: row.updatedAt ?? updatedAt,
  };
}

export async function updateBearyThresholds(thresholds: BearyThresholds) {
  return updateBearySettings({ thresholds });
}

export async function awardPoints(classIds: number[]) {
  const db = await ensureDatabase();
  const lunchGroupId = await activeLunchGroupId(db);
  const placeholders = classIds.map(() => "?").join(", ");
  const rows = await queryAll<{ id: number }>(
    db,
    `SELECT id
     FROM classes
     WHERE lunch_group_id = ?
       AND archived_at IS NULL
       AND id IN (${placeholders})`,
    [lunchGroupId, ...classIds],
  );

  if (rows.length !== classIds.length) {
    throw new ApiError(400, "Choose classrooms from the active lunch group.");
  }

  const batchId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await db.batch([
    prepare(
      db,
      "INSERT INTO point_batches (id, created_at) VALUES (?, ?)",
      [batchId, createdAt],
    ),
    ...classIds.map((classId) =>
      prepare(
        db,
        "INSERT INTO point_events (batch_id, class_id, created_at) VALUES (?, ?, ?)",
        [batchId, classId, createdAt],
      ),
    ),
  ]);

  return { batchId, count: classIds.length };
}

export async function endLunch(now = new Date()) {
  const db = await ensureDatabase();
  const lunchGroupId = await activeLunchGroupId(db);
  const triggeredAt = now.toISOString();
  const existingCeremony = lunchCeremonyFromRow(await queryOne<LunchCeremonyRow>(
    db,
    `SELECT lunch_group_id AS lunchGroupId,
            triggered_at AS triggeredAt, reveal_at AS revealAt,
            ends_at AS endsAt, winner_class_ids AS winnerClassIds
     FROM lunch_ceremony
     WHERE id = 1 AND lunch_group_id = ? AND ends_at > ?`,
    [lunchGroupId, triggeredAt],
  ));
  const existingQuestionDuration = existingCeremony
    ? Date.parse(existingCeremony.revealAt) - Date.parse(existingCeremony.triggeredAt)
    : 0;
  if (existingCeremony && existingQuestionDuration <= LUNCH_CEREMONY_QUESTION_MS) {
    return { success: true, ceremony: existingCeremony, alreadyRunning: true };
  }

  const { today } = leaderboardWindow(now);
  const totals = await queryAll<{ classId: number; total: number }>(
    db,
    `SELECT pe.class_id AS classId, COUNT(*) AS total
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     INNER JOIN classes c ON c.id = pe.class_id
     WHERE pb.undone_at IS NULL
       AND pe.undone_at IS NULL
       AND c.lunch_group_id = ?
       AND c.archived_at IS NULL
       AND pe.created_at >= ?
       AND pe.created_at < ?
     GROUP BY pe.class_id
     ORDER BY total DESC, pe.class_id`,
    [lunchGroupId, today.start, today.end],
  );
  const topScore = count(totals[0]?.total);
  if (topScore < 1) {
    throw new ApiError(409, "Award at least one star before ending lunch.");
  }

  const winnerClassIds = totals
    .filter((row) => count(row.total) === topScore)
    .map((row) => Number(row.classId));
  const revealAt = new Date(now.getTime() + LUNCH_CEREMONY_QUESTION_MS).toISOString();
  const endsAt = new Date(
    now.getTime() + LUNCH_CEREMONY_QUESTION_MS + LUNCH_CEREMONY_WINNERS_MS,
  ).toISOString();

  await prepare(
    db,
    `INSERT INTO lunch_ceremony
       (id, lunch_group_id, triggered_at, reveal_at, ends_at, winner_class_ids)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       lunch_group_id = excluded.lunch_group_id,
       triggered_at = excluded.triggered_at,
       reveal_at = excluded.reveal_at,
       ends_at = excluded.ends_at,
       winner_class_ids = excluded.winner_class_ids`,
    [
      lunchGroupId,
      triggeredAt,
      revealAt,
      endsAt,
      JSON.stringify(winnerClassIds),
    ],
  ).run();

  return {
    success: true,
    ceremony: { triggeredAt, revealAt, endsAt, winnerClassIds },
    alreadyRunning: false,
  };
}

export function validBatchId(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value)
  ) {
    throw new ApiError(400, "A valid point award is required.");
  }
  return value;
}

export async function undoBatch(batchId: string) {
  const db = await ensureDatabase();
  const undoneAt = new Date().toISOString();
  const undoCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const row = await queryOne<{ id: string }>(
    db,
    `UPDATE point_batches
     SET undone_at = ?
     WHERE id = ?
       AND undone_at IS NULL
       AND created_at >= ?
     RETURNING id`,
    [undoneAt, batchId, undoCutoff],
  );

  if (!row) {
    throw new ApiError(409, "That star award can no longer be undone.");
  }

  return { success: true, batchId: row.id };
}

export function validExpectedTotal(value: unknown) {
  if (!Number.isSafeInteger(value) || Number(value) < 0) {
    throw new ApiError(400, "A valid current star total is required.");
  }
  return Number(value);
}

export async function resetToday(expectedTotal: number, now = new Date()) {
  const db = await ensureDatabase();
  const lunchGroupId = await activeLunchGroupId(db);
  const { today } = leaderboardWindow(now);
  const resetAt = now.toISOString();
  const resetEvents = await queryAll<{ id: number; batchId: string }>(
    db,
    `UPDATE point_events
     SET undone_at = ?
     WHERE undone_at IS NULL
       AND created_at >= ?
       AND created_at < ?
       AND class_id IN (
         SELECT id FROM classes
         WHERE lunch_group_id = ? AND archived_at IS NULL
       )
       AND batch_id IN (
         SELECT id FROM point_batches WHERE undone_at IS NULL
       )
       AND ? = (
         SELECT COUNT(*)
         FROM point_events AS active_event
         INNER JOIN point_batches AS active_batch
           ON active_batch.id = active_event.batch_id
         INNER JOIN classes AS active_class
           ON active_class.id = active_event.class_id
         WHERE active_batch.undone_at IS NULL
           AND active_event.undone_at IS NULL
           AND active_class.lunch_group_id = ?
           AND active_class.archived_at IS NULL
           AND active_event.created_at >= ?
           AND active_event.created_at < ?
       )
     RETURNING id, batch_id AS batchId`,
    [
      resetAt,
      today.start,
      today.end,
      lunchGroupId,
      expectedTotal,
      lunchGroupId,
      today.start,
      today.end,
    ],
  );

  const remaining = await queryOne<{ total: number }>(
    db,
    `SELECT COUNT(*) AS total
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     INNER JOIN classes c ON c.id = pe.class_id
     WHERE pb.undone_at IS NULL
       AND pe.undone_at IS NULL
       AND c.lunch_group_id = ?
       AND c.archived_at IS NULL
       AND pe.created_at >= ?
       AND pe.created_at < ?`,
    [lunchGroupId, today.start, today.end],
  );
  const remainingTotal = Number(remaining?.total ?? 0);
  if (
    remainingTotal !== 0 ||
    (expectedTotal > 0 && resetEvents.length === 0)
  ) {
    throw new ApiError(
      409,
      "Today’s stars changed. Review the new total before resetting.",
    );
  }

  return {
    success: true,
    resetCount: expectedTotal,
    batchCount: new Set(resetEvents.map((event) => event.batchId)).size,
  };
}

export function validResetAllConfirmation(value: unknown) {
  if (value !== "RESET ALL STARS") {
    throw new ApiError(400, "Confirm that every star should be reset.");
  }
  return value;
}

export async function resetAllStars(now = new Date()) {
  const db = await ensureDatabase();
  const { today } = leaderboardWindow(now);
  const resetAt = now.toISOString();
  const active = await queryOne<{ total: number }>(
    db,
    `SELECT COUNT(*) AS total
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     WHERE pb.undone_at IS NULL
       AND pe.undone_at IS NULL`,
  );
  const resetCount = count(active?.total);

  await db.batch([
    prepare(
      db,
      `UPDATE point_batches
       SET undone_at = ?
       WHERE undone_at IS NULL`,
      [resetAt],
    ),
    prepare(
      db,
      `INSERT INTO beary_state (id, stage, day_start, day_end, updated_at)
       VALUES (1, 'baby', ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         stage = 'baby',
         day_start = excluded.day_start,
         day_end = excluded.day_end,
         updated_at = excluded.updated_at`,
      [today.start, today.end, resetAt],
    ),
    prepare(
      db,
      `UPDATE beary_group_state
       SET stage = 'baby', day_start = ?, day_end = ?, updated_at = ?`,
      [today.start, today.end, resetAt],
    ),
    ...LUNCH_GROUPS.map((group) =>
      prepare(
        db,
        `INSERT OR IGNORE INTO beary_group_state
           (lunch_group_id, stage, day_start, day_end, updated_at)
         VALUES (?, 'baby', ?, ?, ?)`,
        [group.id, today.start, today.end, resetAt],
      )
    ),
  ]);

  return {
    success: true,
    resetCount,
  };
}

export async function getRecentActivity(limit = 20) {
  const db = await ensureDatabase();
  const lunchGroupId = await activeLunchGroupId(db);
  const { today } = leaderboardWindow();
  const items = await queryAll<{
    id: number;
    batchId: string;
    classId: number;
    className: string;
    mascot: string;
    avatarId: string | null;
    createdAt: string;
  }>(
    db,
    `SELECT
       pe.id AS id,
       pe.batch_id AS batchId,
       pe.class_id AS classId,
       c.name AS className,
       c.mascot AS mascot,
       c.avatar_id AS avatarId,
       pe.created_at AS createdAt
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     INNER JOIN classes c ON c.id = pe.class_id
     WHERE pb.undone_at IS NULL
       AND pe.undone_at IS NULL
       AND c.lunch_group_id = ?
       AND c.archived_at IS NULL
       AND pe.created_at >= ?
       AND pe.created_at < ?
     ORDER BY pe.created_at DESC, pe.id DESC
     LIMIT ?`,
    [lunchGroupId, today.start, today.end, limit],
  );

  return {
    items: items.map((item) => ({
      id: Number(item.id),
      batchId: item.batchId,
      classId: Number(item.classId),
      className: item.className,
      mascot: item.mascot,
      avatarId: item.avatarId,
      createdAt: item.createdAt,
    })),
  };
}

export function normalizedClassName(value: unknown) {
  if (typeof value !== "string") {
    throw new ApiError(400, "Class name is required.");
  }

  const name = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (name.length < 1 || name.length > 40) {
    throw new ApiError(400, "Class name must be between 1 and 40 characters.");
  }
  if (
    Array.from(name).some((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint <= 31 || codePoint === 127;
    })
  ) {
    throw new ApiError(400, "Class name contains unsupported characters.");
  }
  return name;
}

export function normalizedClassMascot(body: Record<string, unknown>) {
  const allowedKeys = new Set(["name", "mascot"]);
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    throw new ApiError(400, "Class details contain an unsupported field.");
  }

  if (typeof body.mascot !== "string") {
    throw new ApiError(400, "Choose a classroom friend.");
  }
  const mascot = body.mascot.normalize("NFKC").trim();
  if (!CLASSROOM_VISUAL_PRESETS.some((preset) => preset.mascot === mascot)) {
    throw new ApiError(400, "Choose an available classroom friend.");
  }
  return mascot;
}

export interface ClassUpdate {
  name?: string;
  lunchGroupId?: number;
}

export function normalizedClassUpdate(
  body: Record<string, unknown>,
  allowId = false,
): ClassUpdate {
  const allowedKeys = new Set(["name", "lunchGroupId"]);
  if (allowId) allowedKeys.add("id");
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    throw new ApiError(400, "Class details contain an unsupported field.");
  }

  const hasName = Object.prototype.hasOwnProperty.call(body, "name");
  const hasLunchGroupId = Object.prototype.hasOwnProperty.call(body, "lunchGroupId");
  if (!hasName && !hasLunchGroupId) {
    throw new ApiError(400, "Change the classroom name or lunch group.");
  }

  const update: ClassUpdate = {};
  if (hasName) update.name = normalizedClassName(body.name);
  if (hasLunchGroupId) {
    update.lunchGroupId = validLunchGroupId(body.lunchGroupId);
  }
  return update;
}

export function validClassId(value: unknown) {
  const id = typeof value === "string" && /^\d+$/u.test(value)
    ? Number(value)
    : value;
  if (!Number.isSafeInteger(id) || Number(id) < 1) {
    throw new ApiError(400, "A valid class id is required.");
  }
  return Number(id);
}

export async function updateClass(id: number, update: ClassUpdate) {
  const db = await ensureDatabase();
  const current = await queryOne<ClassRow>(
    db,
    `SELECT id, name, mascot, lunch_group_id AS lunchGroupId,
            avatar_id AS avatarId, color, shape
     FROM classes
     WHERE id = ? AND archived_at IS NULL`,
    [id],
  );

  if (!current) {
    throw new ApiError(404, "Class not found.");
  }

  const name = update.name ?? current.name;
  const lunchGroupId = update.lunchGroupId ?? Number(current.lunchGroupId);

  if (
    name.toLocaleLowerCase("en-US") !== current.name.toLocaleLowerCase("en-US")
    || lunchGroupId !== Number(current.lunchGroupId)
  ) {
    const duplicate = await queryOne<{ id: number }>(
      db,
      `SELECT id FROM classes
       WHERE id != ?
         AND lunch_group_id = ?
         AND archived_at IS NULL
         AND name = ? COLLATE NOCASE`,
      [id, lunchGroupId, name],
    );
    if (duplicate) {
      throw new ApiError(409, "A class with that name already exists.");
    }
  }

  if (lunchGroupId !== Number(current.lunchGroupId)) {
    const targetGroup = await queryOne<{
      classCount: number;
      duplicateMascotCount: number;
    }>(
      db,
      `SELECT
         COUNT(*) AS classCount,
         SUM(CASE WHEN mascot = ? THEN 1 ELSE 0 END) AS duplicateMascotCount
       FROM classes
       WHERE id != ?
         AND lunch_group_id = ?
         AND archived_at IS NULL`,
      [current.mascot, id, lunchGroupId],
    );
    if (Number(targetGroup?.duplicateMascotCount ?? 0) > 0) {
      throw new ApiError(409, "That classroom friend is already in use.");
    }
    if (Number(targetGroup?.classCount ?? 0) >= MAX_CLASSROOMS_PER_GROUP) {
      throw new ApiError(
        409,
        `You can add up to ${MAX_CLASSROOMS_PER_GROUP} classrooms to one lunch group.`,
      );
    }
  }

  const updatedAt = new Date().toISOString();
  await prepare(
    db,
    `UPDATE classes
     SET name = ?, lunch_group_id = ?, updated_at = ?
     WHERE id = ?`,
    [name, lunchGroupId, updatedAt, id],
  ).run();

  const classroom = await queryOne<UpdatedClassRow>(
    db,
    `SELECT id, name, mascot, lunch_group_id AS lunchGroupId,
            avatar_id AS avatarId, color, shape,
            updated_at AS updatedAt
     FROM classes
     WHERE id = ? AND archived_at IS NULL`,
    [id],
  );

  if (!classroom) throw new ApiError(404, "Class not found.");

  return {
    class: {
      ...classroom,
      id: Number(classroom.id),
    },
    updatedClassIds: [id],
  };
}

export async function renameClass(id: number, name: string) {
  return updateClass(id, { name });
}

export async function archiveClass(id: number) {
  const db = await ensureDatabase();
  const archivedAt = new Date().toISOString();
  const classroom = await queryOne<{
    id: number;
    name: string;
    lunchGroupId: number;
  }>(
    db,
    `UPDATE classes
     SET archived_at = ?, avatar_id = NULL, updated_at = ?
     WHERE id = ? AND archived_at IS NULL
     RETURNING id, name, lunch_group_id AS lunchGroupId`,
    [archivedAt, archivedAt, id],
  );

  if (!classroom) throw new ApiError(404, "Class not found.");

  return {
    success: true,
    class: {
      id: Number(classroom.id),
      name: classroom.name,
      lunchGroupId: Number(classroom.lunchGroupId),
    },
    updatedClassIds: [Number(classroom.id)],
  };
}

export async function createClass(name: string, mascot: string) {
  const db = await ensureDatabase();
  const lunchGroupId = await activeLunchGroupId(db);
  const preset = CLASSROOM_VISUAL_PRESETS.find(
    (item) => item.mascot === mascot,
  );
  if (!preset) {
    throw new ApiError(400, "Choose an available classroom friend.");
  }

  const classroom = await queryOne<CreatedClassRow>(
    db,
    `INSERT INTO classes
       (id, name, mascot, lunch_group_id, avatar_id, color, shape, sort_order)
     SELECT
       (SELECT COALESCE(MAX(id), 0) + 1 FROM classes),
       ?,
       ?,
       ?,
       NULL,
       ?,
       ?,
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM classes)
     WHERE (
       SELECT COUNT(*)
       FROM classes
       WHERE lunch_group_id = ? AND archived_at IS NULL
     ) < ?
       AND NOT EXISTS (
         SELECT 1
         FROM classes AS duplicate
         WHERE duplicate.lunch_group_id = ?
           AND duplicate.archived_at IS NULL
           AND duplicate.name = ? COLLATE NOCASE
       )
       AND NOT EXISTS (
         SELECT 1
         FROM classes AS duplicate
         WHERE duplicate.lunch_group_id = ?
           AND duplicate.archived_at IS NULL
           AND duplicate.mascot = ?
       )
     RETURNING
       id,
       name,
       mascot,
       lunch_group_id AS lunchGroupId,
       avatar_id AS avatarId,
       color,
       shape,
       sort_order AS sortOrder`,
    [
      name,
      preset.mascot,
      lunchGroupId,
      preset.color,
      preset.shape,
      lunchGroupId,
      MAX_CLASSROOMS_PER_GROUP,
      lunchGroupId,
      name,
      lunchGroupId,
      preset.mascot,
    ],
  );

  if (!classroom) {
    const reason = await queryOne<{
      classCount: number;
      duplicateNameCount: number;
      duplicateMascotCount: number;
    }>(
      db,
      `SELECT
         COUNT(*) AS classCount,
         SUM(CASE WHEN name = ? COLLATE NOCASE THEN 1 ELSE 0 END) AS duplicateNameCount,
         SUM(CASE WHEN mascot = ? THEN 1 ELSE 0 END) AS duplicateMascotCount
       FROM classes
       WHERE lunch_group_id = ? AND archived_at IS NULL`,
      [name, preset.mascot, lunchGroupId],
    );
    if (Number(reason?.duplicateNameCount ?? 0) > 0) {
      throw new ApiError(409, "A class with that name already exists.");
    }
    if (Number(reason?.duplicateMascotCount ?? 0) > 0) {
      throw new ApiError(409, "That classroom friend is already in use.");
    }
    if (Number(reason?.classCount ?? 0) >= MAX_CLASSROOMS_PER_GROUP) {
      throw new ApiError(
        409,
        `You can add up to ${MAX_CLASSROOMS_PER_GROUP} classrooms to one lunch group.`,
      );
    }
    throw new ApiError(409, "The class list changed. Please try again.");
  }

  return {
    class: {
      id: Number(classroom.id),
      name: classroom.name,
      mascot: classroom.mascot,
      lunchGroupId: Number(classroom.lunchGroupId),
      avatarId: classroom.avatarId,
      color: classroom.color,
      shape: classroom.shape,
    },
  };
}
