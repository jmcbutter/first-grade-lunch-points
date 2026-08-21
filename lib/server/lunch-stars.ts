import {
  CLASSROOM_VISUAL_PRESETS,
  MAX_CLASSROOMS,
} from "@/app/classroom-visuals";

import { ApiError } from "./api";
import { leaderboardWindow, type ScoreBucket } from "./chicago-time";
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
  color: string;
  shape: string;
}

interface AggregateRow extends Record<string, SqlValue> {
  classId: number;
}

interface RenamedClassRow extends ClassRow {
  updatedAt: string;
}

interface CreatedClassRow extends ClassRow {
  sortOrder: number;
}

export { MAX_CLASSROOMS } from "@/app/classroom-visuals";

function count(value: SqlValue | undefined) {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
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

  const [classRows, aggregateRows, stateRow] = await Promise.all([
    queryAll<ClassRow>(
      db,
      "SELECT id, name, mascot, color, shape FROM classes ORDER BY sort_order, id",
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
    queryOne<{ updatedAt: string | null }>(
      db,
      `SELECT MAX(changed_at) AS updatedAt
       FROM (
         SELECT MAX(updated_at) AS changed_at FROM classes
         UNION ALL
         SELECT MAX(COALESCE(undone_at, created_at)) AS changed_at FROM point_batches
       )`,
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

  return {
    classes,
    updatedAt: stateRow?.updatedAt ?? window.now,
    schoolTotalToday: classes.reduce(
      (total, classroom) => total + classroom.today,
      0,
    ),
  };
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

export async function getRecentActivity(limit = 20) {
  const db = await ensureDatabase();
  const { today } = leaderboardWindow();
  const items = await queryAll<{
    id: number;
    batchId: string;
    className: string;
    mascot: string;
    createdAt: string;
  }>(
    db,
    `SELECT
       pe.id AS id,
       pe.batch_id AS batchId,
       c.name AS className,
       c.mascot AS mascot,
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
      className: item.className,
      mascot: item.mascot,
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

export function validClassId(value: unknown) {
  const id = typeof value === "string" && /^\d+$/u.test(value)
    ? Number(value)
    : value;
  if (!Number.isSafeInteger(id) || Number(id) < 1) {
    throw new ApiError(400, "A valid class id is required.");
  }
  return Number(id);
}

export async function renameClass(id: number, name: string) {
  const db = await ensureDatabase();
  const updatedAt = new Date().toISOString();
  const classroom = await queryOne<RenamedClassRow>(
    db,
    `UPDATE classes
     SET name = ?, updated_at = ?
     WHERE id = ?
     RETURNING id, name, mascot, color, shape, updated_at AS updatedAt`,
    [name, updatedAt, id],
  );

  if (!classroom) {
    throw new ApiError(404, "Class not found.");
  }

  return {
    class: {
      ...classroom,
      id: Number(classroom.id),
    },
  };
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
    `INSERT INTO classes (id, name, mascot, color, shape, sort_order)
     SELECT
       COALESCE(MAX(id), 0) + 1,
       ?,
       ?,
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
      color: classroom.color,
      shape: classroom.shape,
    },
  };
}
