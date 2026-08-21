import { CLASSROOM_VISUAL_PRESETS } from "@/app/classroom-visuals";
import { getD1 } from "@/db";

export type SqlValue = string | number | null;

interface QueryResult<Row = Record<string, SqlValue>> {
  results?: Row[];
  meta?: {
    changes?: number;
    rows_written?: number;
  };
}

interface PreparedStatement {
  bind(...values: SqlValue[]): PreparedStatement;
  all<Row = Record<string, SqlValue>>(): Promise<QueryResult<Row>>;
  run(): Promise<QueryResult>;
}

interface DatabaseBinding {
  prepare(sql: string): PreparedStatement;
  batch(statements: PreparedStatement[]): Promise<QueryResult[]>;
}

const CREATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    mascot TEXT NOT NULL,
    color TEXT NOT NULL,
    shape TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS classes_sort_order_idx ON classes (sort_order)",
  `CREATE TABLE IF NOT EXISTS point_batches (
    id TEXT PRIMARY KEY NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    undone_at TEXT
  )`,
  "CREATE INDEX IF NOT EXISTS point_batches_active_created_at_idx ON point_batches (undone_at, created_at)",
  `CREATE TABLE IF NOT EXISTS point_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
    batch_id TEXT NOT NULL REFERENCES point_batches(id) ON DELETE CASCADE,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS point_events_batch_class_idx ON point_events (batch_id, class_id)",
  "CREATE INDEX IF NOT EXISTS point_events_created_at_idx ON point_events (created_at)",
  "CREATE INDEX IF NOT EXISTS point_events_class_created_at_idx ON point_events (class_id, created_at)",
  `CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY NOT NULL,
    failed_count INTEGER NOT NULL,
    window_started INTEGER NOT NULL,
    locked_until INTEGER
  )`,
];

export const SEED_CLASSES = [
  {
    id: 1,
    name: "Sunny Bunnies",
    ...CLASSROOM_VISUAL_PRESETS[0],
    sortOrder: 1,
  },
  {
    id: 2,
    name: "Fantastic Foxes",
    ...CLASSROOM_VISUAL_PRESETS[1],
    sortOrder: 2,
  },
  {
    id: 3,
    name: "Happy Frogs",
    ...CLASSROOM_VISUAL_PRESETS[2],
    sortOrder: 3,
  },
  {
    id: 4,
    name: "Brave Bears",
    ...CLASSROOM_VISUAL_PRESETS[3],
    sortOrder: 4,
  },
  {
    id: 5,
    name: "Wise Owls",
    ...CLASSROOM_VISUAL_PRESETS[4],
    sortOrder: 5,
  },
  {
    id: 6,
    name: "Cool Cats",
    ...CLASSROOM_VISUAL_PRESETS[5],
    sortOrder: 6,
  },
] as const;

const initializationPromises = new WeakMap<object, Promise<void>>();

export function database() {
  return getD1() as unknown as DatabaseBinding;
}

function boundStatement(
  db: DatabaseBinding,
  sql: string,
  bindings: SqlValue[],
) {
  const statement = db.prepare(sql);
  return bindings.length > 0 ? statement.bind(...bindings) : statement;
}

async function initialize(db: DatabaseBinding) {
  const existing = await db
    .prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name IN ('classes', 'point_batches', 'point_events', 'login_attempts')",
    )
    .all<{ count: number }>();
  const tableCount = Number(existing.results?.[0]?.count ?? 0);

  if (tableCount < 4) {
    await db.batch(CREATE_STATEMENTS.map((sql) => db.prepare(sql)));
  }

  const seeded = await db
    .prepare("SELECT COUNT(*) AS count FROM classes WHERE id BETWEEN 1 AND 6")
    .all<{ count: number }>();

  if (Number(seeded.results?.[0]?.count ?? 0) < SEED_CLASSES.length) {
    await db.batch(
      SEED_CLASSES.map((item) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO classes (id, name, mascot, color, shape, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
          )
          .bind(
            item.id,
            item.name,
            item.mascot,
            item.color,
            item.shape,
            item.sortOrder,
          ),
      ),
    );
  }
}

export async function ensureDatabase() {
  const db = database();
  const key = db as unknown as object;
  let promise = initializationPromises.get(key);

  if (!promise) {
    promise = initialize(db);
    initializationPromises.set(key, promise);
  }

  try {
    await promise;
  } catch (error) {
    initializationPromises.delete(key);
    throw error;
  }

  return db;
}

export async function queryAll<Row>(
  db: DatabaseBinding,
  sql: string,
  bindings: SqlValue[] = [],
) {
  const result = await boundStatement(db, sql, bindings).all<Row>();
  return result.results ?? [];
}

export async function queryOne<Row>(
  db: DatabaseBinding,
  sql: string,
  bindings: SqlValue[] = [],
) {
  const rows = await queryAll<Row>(db, sql, bindings);
  return rows[0] ?? null;
}

export function prepare(
  db: DatabaseBinding,
  sql: string,
  bindings: SqlValue[] = [],
) {
  return boundStatement(db, sql, bindings);
}
