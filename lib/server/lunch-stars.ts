import {
  CLASSROOM_VISUAL_PRESETS,
  MAX_CLASSROOMS,
} from "@/app/classroom-visuals";
import { classroomAvatarOption } from "@/app/classroom-avatars";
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
  avatarKey: string | null;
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
  updatedAt?: string;
}

interface BearyStateRow {
  stage: string;
  dayStart: string;
  dayEnd: string;
  updatedAt: string;
}

type LunchStarsDatabase = Awaited<ReturnType<typeof ensureDatabase>>;

export { MAX_CLASSROOMS } from "@/app/classroom-visuals";

function count(value: SqlValue | undefined) {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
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

function currentBearyDay(window: LeaderboardWindow): ScoreBucket {
  return window.today;
}

async function activePointTotal(db: LunchStarsDatabase, range: ScoreBucket) {
  const row = await queryOne<{ total: number }>(
    db,
    `SELECT COUNT(*) AS total
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     WHERE pb.undone_at IS NULL
       AND pe.created_at >= ?
       AND pe.created_at < ?`,
    [range.start, range.end],
  );
  return count(row?.total);
}

async function resolveBearyProgress(
  db: LunchStarsDatabase,
  window: LeaderboardWindow,
  schoolTotalToday: number,
  thresholds: BearyThresholds,
  dailyDropLimit: number,
) {
  const activeDay = currentBearyDay(window);
  await prepare(
    db,
    `INSERT OR IGNORE INTO beary_state (id, stage, day_start, day_end)
     VALUES (1, 'baby', ?, ?)`,
    [activeDay.start, activeDay.end],
  ).run();

  let state = await queryOne<BearyStateRow>(
    db,
    `SELECT stage, day_start AS dayStart, day_end AS dayEnd,
            updated_at AS updatedAt
     FROM beary_state
     WHERE id = 1`,
  );
  if (!state) throw new ApiError(500, "Beary’s daily stage could not be loaded.");

  if (state.dayStart < activeDay.start) {
    const wasBackfilledAfterItsDay = state.updatedAt >= state.dayEnd;
    let nextStartStage: BearyStage = "baby";
    if (!wasBackfilledAfterItsDay) {
      const priorStartStage: BearyStage = isBearyStage(state.stage) ? state.stage : "baby";
      const priorTotal = await activePointTotal(db, {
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
      `UPDATE beary_state
       SET stage = ?, day_start = ?, day_end = ?, updated_at = ?
       WHERE id = 1 AND day_start = ?`,
      [nextStartStage, activeDay.start, activeDay.end, updatedAt, state.dayStart],
    ).run();
    state = await queryOne<BearyStateRow>(
      db,
      `SELECT stage, day_start AS dayStart, day_end AS dayEnd,
              updated_at AS updatedAt
       FROM beary_state
       WHERE id = 1`,
    );
    if (!state) throw new ApiError(500, "Beary’s daily stage could not be updated.");
  }

  const dayStartStage: BearyStage = isBearyStage(state.stage) ? state.stage : "baby";
  return bearyStageProgressFrom(dayStartStage, schoolTotalToday, thresholds);
}

export async function getLeaderboard(now = new Date()) {
  const db = await ensureDatabase();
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

  const [classRows, aggregateRows, settingsRow] = await Promise.all([
    queryAll<ClassRow>(
      db,
      "SELECT id, name, mascot, avatar_key AS avatarKey, color, shape FROM classes ORDER BY sort_order, id",
    ),
    queryAll<AggregateRow>(
      db,
      `SELECT pe.class_id AS classId, ${projections}
       FROM point_events pe
       INNER JOIN point_batches pb ON pb.id = pe.batch_id
       WHERE pb.undone_at IS NULL
         AND pe.created_at >= ?
         AND pe.created_at < ?
       GROUP BY pe.class_id`,
      [...bucketBindings, window.earliest, window.now],
    ),
    queryOne<BearySettingsRow>(
      db,
      `SELECT toddler, kid, teen_threshold AS teen, adult, swole,
              daily_drop_limit AS dailyDropLimit,
              updated_at AS updatedAt
       FROM beary_settings
       WHERE id = 1`,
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
      avatarKey: classroom.avatarKey,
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
  const bearyDayProgress = await resolveBearyProgress(
    db,
    window,
    schoolTotalToday,
    bearyThresholds,
    dailyDropLimit,
  );
  const stateRow = await queryOne<{ updatedAt: string | null }>(
    db,
    `SELECT MAX(changed_at) AS updatedAt
     FROM (
       SELECT MAX(updated_at) AS changed_at FROM classes
       UNION ALL
       SELECT MAX(updated_at) AS changed_at FROM beary_settings
       UNION ALL
       SELECT MAX(updated_at) AS changed_at FROM beary_state
       UNION ALL
       SELECT MAX(COALESCE(undone_at, created_at)) AS changed_at FROM point_batches
     )`,
  );

  return {
    classes,
    updatedAt: stateRow?.updatedAt ?? window.now,
    schoolTotalToday,
    bearyThresholds,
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
  const allowedKeys = new Set<string>([...BEARY_THRESHOLD_KEYS, "dailyDropLimit"]);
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
  return {
    thresholds,
    dailyDropLimit: Object.prototype.hasOwnProperty.call(body, "dailyDropLimit")
      ? Number(body.dailyDropLimit)
      : undefined,
  };
}

export async function updateBearySettings({
  thresholds,
  dailyDropLimit,
}: {
  thresholds: BearyThresholds;
  dailyDropLimit?: number;
}) {
  const db = await ensureDatabase();
  const updatedAt = new Date().toISOString();
  const current = dailyDropLimit === undefined
    ? await queryOne<BearySettingsRow>(
        db,
        `SELECT toddler, kid, teen_threshold AS teen, adult, swole,
                daily_drop_limit AS dailyDropLimit
         FROM beary_settings
         WHERE id = 1`,
      )
    : null;
  const savedDailyDropLimit = dailyDropLimit ?? dailyDropLimitFromRow(current);
  const row = await queryOne<BearySettingsRow>(
    db,
    `INSERT INTO beary_settings
       (id, toddler, kid, teen_threshold, adult, swole, daily_drop_limit, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       toddler = excluded.toddler,
       kid = excluded.kid,
       teen_threshold = excluded.teen_threshold,
       adult = excluded.adult,
       swole = excluded.swole,
       daily_drop_limit = excluded.daily_drop_limit,
       updated_at = excluded.updated_at
     RETURNING toddler, kid, teen_threshold AS teen, adult, swole,
               daily_drop_limit AS dailyDropLimit,
               updated_at AS updatedAt`,
    [
      thresholds.toddler,
      thresholds.kid,
      thresholds.teen,
      thresholds.adult,
      thresholds.swole,
      savedDailyDropLimit,
      updatedAt,
    ],
  );

  if (!row) {
    throw new ApiError(500, "Beary’s stage goals could not be saved.");
  }

  return {
    bearyThresholds: thresholdsFromRow(row),
    bearyDailyDropLimit: dailyDropLimitFromRow(row),
    updatedAt: row.updatedAt ?? updatedAt,
  };
}

export async function updateBearyThresholds(thresholds: BearyThresholds) {
  return updateBearySettings({ thresholds });
}

export async function awardPoints(classIds: number[]) {
  const db = await ensureDatabase();
  const placeholders = classIds.map(() => "?").join(", ");
  const rows = await queryAll<{ id: number }>(
    db,
    `SELECT id FROM classes WHERE id IN (${placeholders})`,
    classIds,
  );

  if (rows.length !== classIds.length) {
    throw new ApiError(400, "One or more selected classes do not exist.");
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
  const { today } = leaderboardWindow(now);
  const resetAt = now.toISOString();
  const resetBatches = await queryAll<{ id: string }>(
    db,
    `UPDATE point_batches
     SET undone_at = ?
     WHERE undone_at IS NULL
       AND created_at >= ?
       AND created_at < ?
       AND ? = (
         SELECT COUNT(*)
         FROM point_events AS active_event
         INNER JOIN point_batches AS active_batch
           ON active_batch.id = active_event.batch_id
         WHERE active_batch.undone_at IS NULL
           AND active_event.created_at >= ?
           AND active_event.created_at < ?
       )
     RETURNING id`,
    [
      resetAt,
      today.start,
      today.end,
      expectedTotal,
      today.start,
      today.end,
    ],
  );

  const remaining = await queryOne<{ total: number }>(
    db,
    `SELECT COUNT(*) AS total
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     WHERE pb.undone_at IS NULL
       AND pe.created_at >= ?
       AND pe.created_at < ?`,
    [today.start, today.end],
  );
  const remainingTotal = Number(remaining?.total ?? 0);
  if (
    remainingTotal !== 0 ||
    (expectedTotal > 0 && resetBatches.length === 0)
  ) {
    throw new ApiError(
      409,
      "Today’s stars changed. Review the new total before resetting.",
    );
  }

  return {
    success: true,
    resetCount: expectedTotal,
    batchCount: resetBatches.length,
  };
}

export async function getRecentActivity(limit = 20) {
  const db = await ensureDatabase();
  const { today } = leaderboardWindow();
  const items = await queryAll<{
    id: number;
    batchId: string;
    classId: number;
    className: string;
    mascot: string;
    avatarKey: string | null;
    createdAt: string;
  }>(
    db,
    `SELECT
       pe.id AS id,
       pe.batch_id AS batchId,
       pe.class_id AS classId,
       c.name AS className,
       c.mascot AS mascot,
       c.avatar_key AS avatarKey,
       pe.created_at AS createdAt
     FROM point_events pe
     INNER JOIN point_batches pb ON pb.id = pe.batch_id
     INNER JOIN classes c ON c.id = pe.class_id
     WHERE pb.undone_at IS NULL
       AND pe.created_at >= ?
       AND pe.created_at < ?
     ORDER BY pe.created_at DESC, pe.id DESC
     LIMIT ?`,
    [today.start, today.end, limit],
  );

  return {
    items: items.map((item) => ({
      id: Number(item.id),
      batchId: item.batchId,
      classId: Number(item.classId),
      className: item.className,
      mascot: item.mascot,
      avatarKey: item.avatarKey,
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
  avatarKey?: string | null;
}

export function normalizedClassUpdate(
  body: Record<string, unknown>,
  allowId = false,
): ClassUpdate {
  const allowedKeys = new Set(["name", "avatarKey"]);
  if (allowId) allowedKeys.add("id");
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    throw new ApiError(400, "Class details contain an unsupported field.");
  }

  const hasName = Object.prototype.hasOwnProperty.call(body, "name");
  const hasAvatarKey = Object.prototype.hasOwnProperty.call(body, "avatarKey");
  if (!hasName && !hasAvatarKey) {
    throw new ApiError(400, "Change the classroom name or picture.");
  }

  const update: ClassUpdate = {};
  if (hasName) update.name = normalizedClassName(body.name);
  if (hasAvatarKey) {
    if (body.avatarKey === null) {
      update.avatarKey = null;
    } else if (
      typeof body.avatarKey === "string" &&
      classroomAvatarOption(body.avatarKey.normalize("NFKC").trim())
    ) {
      update.avatarKey = body.avatarKey.normalize("NFKC").trim();
    } else {
      throw new ApiError(400, "Choose a picture from the avatar library.");
    }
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
    `SELECT id, name, mascot, avatar_key AS avatarKey, color, shape
     FROM classes
     WHERE id = ?`,
    [id],
  );

  if (!current) {
    throw new ApiError(404, "Class not found.");
  }

  const name = update.name ?? current.name;
  const avatarKey = update.avatarKey === undefined
    ? current.avatarKey
    : update.avatarKey;

  if (name.toLocaleLowerCase("en-US") !== current.name.toLocaleLowerCase("en-US")) {
    const duplicate = await queryOne<{ id: number }>(
      db,
      "SELECT id FROM classes WHERE id != ? AND name = ? COLLATE NOCASE",
      [id, name],
    );
    if (duplicate) {
      throw new ApiError(409, "A class with that name already exists.");
    }
  }

  const updatedAt = new Date().toISOString();
  const avatarOwner = avatarKey && avatarKey !== current.avatarKey
    ? await queryOne<{ id: number }>(
        db,
        "SELECT id FROM classes WHERE avatar_key = ? AND id != ?",
        [avatarKey, id],
      )
    : null;

  try {
    if (avatarOwner) {
      const statements = [
        prepare(
          db,
          "UPDATE classes SET avatar_key = NULL, updated_at = ? WHERE id IN (?, ?)",
          [updatedAt, id, Number(avatarOwner.id)],
        ),
      ];
      if (current.avatarKey) {
        statements.push(
          prepare(
            db,
            "UPDATE classes SET avatar_key = ?, updated_at = ? WHERE id = ?",
            [current.avatarKey, updatedAt, Number(avatarOwner.id)],
          ),
        );
      }
      statements.push(
        prepare(
          db,
          "UPDATE classes SET name = ?, avatar_key = ?, updated_at = ? WHERE id = ?",
          [name, avatarKey, updatedAt, id],
        ),
      );
      await db.batch(statements);
    } else {
      await prepare(
        db,
        "UPDATE classes SET name = ?, avatar_key = ?, updated_at = ? WHERE id = ?",
        [name, avatarKey, updatedAt, id],
      ).run();
    }
  } catch (error) {
    if (error instanceof Error && /unique|constraint/iu.test(error.message)) {
      throw new ApiError(409, "That avatar assignment just changed. Please try again.");
    }
    throw error;
  }

  const classroom = await queryOne<UpdatedClassRow>(
    db,
    `SELECT id, name, mascot, avatar_key AS avatarKey, color, shape,
            updated_at AS updatedAt
     FROM classes
     WHERE id = ?`,
    [id],
  );

  if (!classroom) throw new ApiError(404, "Class not found.");

  return {
    class: {
      ...classroom,
      id: Number(classroom.id),
    },
    swappedWithId: avatarOwner ? Number(avatarOwner.id) : null,
    updatedClassIds: avatarOwner
      ? [id, Number(avatarOwner.id)]
      : [id],
  };
}

export async function renameClass(id: number, name: string) {
  return updateClass(id, { name });
}

export async function createClass(name: string, mascot: string) {
  const db = await ensureDatabase();
  const preset = CLASSROOM_VISUAL_PRESETS.find(
    (item) => item.mascot === mascot,
  );
  if (!preset) {
    throw new ApiError(400, "Choose an available classroom friend.");
  }

  const classroom = await queryOne<CreatedClassRow>(
    db,
    `INSERT INTO classes (id, name, mascot, avatar_key, color, shape, sort_order)
     SELECT
       COALESCE(MAX(id), 0) + 1,
       ?,
       ?,
       NULL,
       ?,
       ?,
       COALESCE(MAX(sort_order), 0) + 1
     FROM classes
     HAVING COUNT(*) < ?
       AND NOT EXISTS (
         SELECT 1
         FROM classes AS duplicate
         WHERE duplicate.name = ? COLLATE NOCASE
       )
       AND NOT EXISTS (
         SELECT 1
         FROM classes AS duplicate
         WHERE duplicate.mascot = ?
       )
     RETURNING
       id,
       name,
       mascot,
       avatar_key AS avatarKey,
       color,
       shape,
       sort_order AS sortOrder`,
    [
      name,
      preset.mascot,
      preset.color,
      preset.shape,
      MAX_CLASSROOMS,
      name,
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
       FROM classes`,
      [name, preset.mascot],
    );
    if (Number(reason?.duplicateNameCount ?? 0) > 0) {
      throw new ApiError(409, "A class with that name already exists.");
    }
    if (Number(reason?.duplicateMascotCount ?? 0) > 0) {
      throw new ApiError(409, "That classroom friend is already in use.");
    }
    if (Number(reason?.classCount ?? 0) >= MAX_CLASSROOMS) {
      throw new ApiError(409, `You can add up to ${MAX_CLASSROOMS} classes.`);
    }
    throw new ApiError(409, "The class list changed. Please try again.");
  }

  return {
    class: {
      id: Number(classroom.id),
      name: classroom.name,
      mascot: classroom.mascot,
      avatarKey: classroom.avatarKey,
      color: classroom.color,
      shape: classroom.shape,
    },
  };
}
