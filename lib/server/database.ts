import { CLASSROOM_VISUAL_PRESETS } from "@/app/classroom-visuals";
import {
  DEFAULT_LUNCH_GROUP_ID,
  LUNCH_GROUPS,
} from "@/app/lunch-groups";
import {
  DEFAULT_BEARY_DAILY_DROP_LIMIT,
  DEFAULT_BEARY_THRESHOLDS,
} from "@/app/beary-thresholds";
import { DEFAULT_SEASONAL_THEME } from "@/app/seasonal-themes";
import { DEFAULT_SWOLE_BEARY } from "@/app/swole-poses";
import { getD1 } from "@/db";
import {
  DEFAULT_CLASSROOM_AVATARS,
  DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID,
} from "./default-classroom-avatars";

export type SqlValue = string | number | null;
export type SqlBinding = SqlValue | ArrayBuffer | ArrayBufferView;

interface QueryResult<Row = Record<string, SqlValue>> {
  results?: Row[];
  meta?: {
    changes?: number;
    rows_written?: number;
  };
}

interface PreparedStatement {
  bind(...values: SqlBinding[]): PreparedStatement;
  all<Row = Record<string, SqlValue>>(): Promise<QueryResult<Row>>;
  run(): Promise<QueryResult>;
}

interface DatabaseBinding {
  prepare(sql: string): PreparedStatement;
  batch(statements: PreparedStatement[]): Promise<QueryResult[]>;
}

const CREATE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS lunch_groups (
    id INTEGER PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS lunch_groups_name_idx ON lunch_groups (name)",
  "CREATE UNIQUE INDEX IF NOT EXISTS lunch_groups_sort_order_idx ON lunch_groups (sort_order)",
  `CREATE TABLE IF NOT EXISTS lunch_group_state (
    id INTEGER PRIMARY KEY NOT NULL,
    active_lunch_group_id INTEGER NOT NULL DEFAULT 1 REFERENCES lunch_groups(id) ON DELETE RESTRICT,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CONSTRAINT lunch_group_state_singleton_check CHECK (id = 1)
  )`,
  `CREATE TABLE IF NOT EXISTS classroom_avatars (
    id TEXT PRIMARY KEY NOT NULL,
    mime_type TEXT NOT NULL,
    image_data BLOB NOT NULL,
    byte_size INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CONSTRAINT classroom_avatars_mime_type_check CHECK (mime_type = 'image/webp'),
    CONSTRAINT classroom_avatars_byte_size_check CHECK (byte_size BETWEEN 1 AND 262144)
  )`,
  `CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    mascot TEXT NOT NULL,
    lunch_group_id INTEGER NOT NULL DEFAULT 1,
    avatar_id TEXT REFERENCES classroom_avatars(id) ON DELETE SET NULL,
    avatar_key TEXT,
    color TEXT NOT NULL,
    shape TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    archived_at TEXT
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS classes_sort_order_idx ON classes (sort_order)",
  `CREATE TABLE IF NOT EXISTS theme_settings (
    id INTEGER PRIMARY KEY NOT NULL,
    seasonal_theme TEXT NOT NULL DEFAULT 'everyday',
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CONSTRAINT theme_settings_singleton_check CHECK (id = 1),
    CONSTRAINT theme_settings_seasonal_theme_check CHECK (
      seasonal_theme IN ('everyday', 'fall-leaves', 'fall-pumpkins', 'fall-foliage')
    )
  )`,
  `CREATE TABLE IF NOT EXISTS beary_settings (
    id INTEGER PRIMARY KEY NOT NULL,
    toddler INTEGER NOT NULL DEFAULT 10,
    kid INTEGER NOT NULL DEFAULT 20,
    teen_threshold INTEGER NOT NULL DEFAULT 30,
    adult INTEGER NOT NULL DEFAULT 40,
    swole INTEGER NOT NULL DEFAULT 50,
    daily_drop_limit INTEGER NOT NULL DEFAULT 0,
    swole_beary TEXT NOT NULL DEFAULT 'classic',
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CONSTRAINT beary_settings_singleton_check CHECK (id = 1),
    CONSTRAINT beary_settings_thresholds_check CHECK (
      toddler BETWEEN 1 AND 999
      AND kid BETWEEN 1 AND 999
      AND teen_threshold BETWEEN 1 AND 999
      AND adult BETWEEN 1 AND 999
      AND swole BETWEEN 1 AND 999
      AND toddler < kid
      AND kid < teen_threshold
      AND teen_threshold < adult
      AND adult < swole
    ),
    CONSTRAINT beary_settings_daily_drop_limit_check CHECK (
      daily_drop_limit BETWEEN 0 AND 999
    ),
    CONSTRAINT beary_settings_swole_beary_check CHECK (
      swole_beary IN ('classic', 'cheer', 'band', 'football')
    )
  )`,
  `CREATE TABLE IF NOT EXISTS beary_state (
    id INTEGER PRIMARY KEY NOT NULL,
    stage TEXT NOT NULL DEFAULT 'baby',
    day_start TEXT NOT NULL,
    day_end TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CONSTRAINT beary_state_singleton_check CHECK (id = 1),
    CONSTRAINT beary_state_stage_check CHECK (
      stage IN ('baby', 'toddler', 'kid', 'teen', 'adult', 'swole')
    ),
    CONSTRAINT beary_state_day_window_check CHECK (day_start < day_end)
  )`,
  `CREATE TABLE IF NOT EXISTS beary_group_state (
    lunch_group_id INTEGER PRIMARY KEY NOT NULL REFERENCES lunch_groups(id) ON DELETE CASCADE,
    stage TEXT NOT NULL DEFAULT 'baby',
    day_start TEXT NOT NULL,
    day_end TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CONSTRAINT beary_group_state_stage_check CHECK (
      stage IN ('baby', 'toddler', 'kid', 'teen', 'adult', 'swole')
    ),
    CONSTRAINT beary_group_state_day_window_check CHECK (day_start < day_end)
  )`,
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
    undone_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS point_events_batch_class_idx ON point_events (batch_id, class_id)",
  "CREATE INDEX IF NOT EXISTS point_events_created_at_idx ON point_events (created_at)",
  "CREATE INDEX IF NOT EXISTS point_events_class_created_at_idx ON point_events (class_id, created_at)",
  `CREATE TABLE IF NOT EXISTS lunch_ceremony (
    id INTEGER PRIMARY KEY NOT NULL,
    lunch_group_id INTEGER NOT NULL DEFAULT 1,
    triggered_at TEXT NOT NULL,
    reveal_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    winner_class_ids TEXT NOT NULL,
    CONSTRAINT lunch_ceremony_singleton_check CHECK (id = 1),
    CONSTRAINT lunch_ceremony_timing_check CHECK (
      triggered_at < reveal_at AND reveal_at < ends_at
    )
  )`,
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
    avatarId: DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID[1],
    sortOrder: 1,
  },
  {
    id: 2,
    name: "Fantastic Foxes",
    ...CLASSROOM_VISUAL_PRESETS[1],
    avatarId: DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID[2],
    sortOrder: 2,
  },
  {
    id: 3,
    name: "Happy Frogs",
    ...CLASSROOM_VISUAL_PRESETS[2],
    avatarId: DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID[3],
    sortOrder: 3,
  },
  {
    id: 4,
    name: "Brave Bears",
    ...CLASSROOM_VISUAL_PRESETS[3],
    avatarId: DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID[4],
    sortOrder: 4,
  },
  {
    id: 5,
    name: "Wise Owls",
    ...CLASSROOM_VISUAL_PRESETS[4],
    avatarId: DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID[5],
    sortOrder: 5,
  },
  {
    id: 6,
    name: "Cool Cats",
    ...CLASSROOM_VISUAL_PRESETS[5],
    avatarId: DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID[6],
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
  bindings: SqlBinding[],
) {
  const statement = db.prepare(sql);
  return bindings.length > 0 ? statement.bind(...bindings) : statement;
}

function base64Bytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function initialize(db: DatabaseBinding) {
  const existing = await db
    .prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name IN ('lunch_groups', 'lunch_group_state', 'classroom_avatars', 'classes', 'theme_settings', 'beary_settings', 'beary_state', 'beary_group_state', 'point_batches', 'point_events', 'lunch_ceremony', 'login_attempts')",
    )
    .all<{ count: number }>();
  const tableCount = Number(existing.results?.[0]?.count ?? 0);

  if (tableCount < 12) {
    await db.batch(CREATE_STATEMENTS.map((sql) => db.prepare(sql)));
  }

  await db.batch(
    LUNCH_GROUPS.map((group, index) =>
      db
        .prepare(
          `INSERT INTO lunch_groups (id, name, sort_order)
           VALUES (?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             sort_order = excluded.sort_order`,
        )
        .bind(group.id, group.name, index + 1),
    ),
  );
  await db
    .prepare(
      `INSERT OR IGNORE INTO lunch_group_state (id, active_lunch_group_id)
       VALUES (1, ?)`,
    )
    .bind(DEFAULT_LUNCH_GROUP_ID)
    .run();

  await db
    .prepare(
      `INSERT OR IGNORE INTO theme_settings (id, seasonal_theme)
       VALUES (1, ?)`,
    )
    .bind(DEFAULT_SEASONAL_THEME)
    .run();

  const bearyColumns = await db
    .prepare("PRAGMA table_info(beary_settings)")
    .all<{ name: string }>();
  const needsTeenThreshold = !(bearyColumns.results ?? []).some(
    (column) => column.name === "teen_threshold",
  );

  if (needsTeenThreshold) {
    await db
      .prepare("ALTER TABLE beary_settings ADD COLUMN teen_threshold INTEGER")
      .run();
    await db
      .prepare(
        `UPDATE beary_settings
         SET
           toddler = CASE
             WHEN toddler = 10 AND kid = 20 AND adult = 30 AND swole = 40 THEN 10
             WHEN adult - kid >= 2 OR swole - adult >= 2 OR swole <= 998 THEN toddler
             ELSE 10
           END,
           kid = CASE
             WHEN toddler = 10 AND kid = 20 AND adult = 30 AND swole = 40 THEN 20
             WHEN adult - kid >= 2 OR swole - adult >= 2 OR swole <= 998 THEN kid
             ELSE 20
           END,
           teen_threshold = CASE
             WHEN toddler = 10 AND kid = 20 AND adult = 30 AND swole = 40 THEN 30
             WHEN adult - kid >= 2 THEN kid + CAST((adult - kid) / 2 AS INTEGER)
             WHEN swole - adult >= 2 THEN adult
             WHEN swole <= 998 THEN adult
             ELSE 30
           END,
           adult = CASE
             WHEN toddler = 10 AND kid = 20 AND adult = 30 AND swole = 40 THEN 40
             WHEN adult - kid >= 2 THEN adult
             WHEN swole - adult >= 2 THEN adult + CAST((swole - adult) / 2 AS INTEGER)
             WHEN swole <= 998 THEN swole
             ELSE 40
           END,
           swole = CASE
             WHEN toddler = 10 AND kid = 20 AND adult = 30 AND swole = 40 THEN 50
             WHEN adult - kid >= 2 OR swole - adult >= 2 THEN swole
             WHEN swole <= 998 THEN swole + 1
             ELSE 50
           END,
           updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = 1`,
      )
      .run();
  }

  const refreshedBearyColumns = await db
    .prepare("PRAGMA table_info(beary_settings)")
    .all<{ name: string }>();
  const needsDailyDropLimit = !(refreshedBearyColumns.results ?? []).some(
    (column) => column.name === "daily_drop_limit",
  );

  if (needsDailyDropLimit) {
    await db
      .prepare(
        "ALTER TABLE beary_settings ADD COLUMN daily_drop_limit INTEGER NOT NULL DEFAULT 0 CHECK (daily_drop_limit BETWEEN 0 AND 999)",
      )
      .run();
  }

  const needsSwoleBeary = !(refreshedBearyColumns.results ?? []).some(
    (column) => column.name === "swole_beary",
  );

  if (needsSwoleBeary) {
    await db
      .prepare(
        "ALTER TABLE beary_settings ADD COLUMN swole_beary TEXT NOT NULL DEFAULT 'classic' CHECK (swole_beary IN ('classic', 'cheer', 'band', 'football'))",
      )
      .run();
  }

  await db
    .prepare(
      `INSERT OR IGNORE INTO beary_settings
         (id, toddler, kid, teen_threshold, adult, swole, daily_drop_limit, swole_beary)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      DEFAULT_BEARY_THRESHOLDS.toddler,
      DEFAULT_BEARY_THRESHOLDS.kid,
      DEFAULT_BEARY_THRESHOLDS.teen,
      DEFAULT_BEARY_THRESHOLDS.adult,
      DEFAULT_BEARY_THRESHOLDS.swole,
      DEFAULT_BEARY_DAILY_DROP_LIMIT,
      DEFAULT_SWOLE_BEARY,
    )
    .run();

  const classColumns = await db
    .prepare("PRAGMA table_info(classes)")
    .all<{ name: string }>();
  const needsArchivedAtColumn = !(classColumns.results ?? []).some(
    (column) => column.name === "archived_at",
  );
  if (needsArchivedAtColumn) {
    await db
      .prepare("ALTER TABLE classes ADD COLUMN archived_at TEXT")
      .run();
  }

  const hasLegacyAvatarColumn = (classColumns.results ?? []).some(
    (column) => column.name === "avatar_key",
  );
  const needsAvatarIdColumn = !(classColumns.results ?? []).some(
    (column) => column.name === "avatar_id",
  );
  if (needsAvatarIdColumn) {
    await db
      .prepare(
        "ALTER TABLE classes ADD COLUMN avatar_id TEXT REFERENCES classroom_avatars(id) ON DELETE SET NULL",
      )
      .run();
  }

  await db.batch(
    DEFAULT_CLASSROOM_AVATARS.map((avatar) => {
      const classId = Object.entries(DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID)
        .find(([, avatarId]) => avatarId === avatar.id)?.[0];
      if (!classId) throw new Error(`Default avatar ${avatar.id} has no classroom.`);

      const bytes = base64Bytes(avatar.base64);
      return db
        .prepare(
          `INSERT OR IGNORE INTO classroom_avatars
             (id, mime_type, image_data, byte_size)
           SELECT ?, ?, ?, ?
           WHERE NOT EXISTS (
             SELECT 1 FROM classes WHERE id = ?
           ) OR EXISTS (
             SELECT 1
             FROM classes
             WHERE id = ?
               AND archived_at IS NULL
               AND (avatar_id IS NULL OR avatar_id = ?)
           )`,
        )
        .bind(
          avatar.id,
          avatar.mimeType,
          bytes,
          bytes.byteLength,
          Number(classId),
          Number(classId),
          avatar.id,
        );
    }),
  );

  // The avatar rows must exist before assignments are migrated because avatar_id
  // is a foreign key. A replaced starter avatar is not re-seeded on a later boot.
  if (hasLegacyAvatarColumn) {
    await db
      .prepare(
        `UPDATE classes
         SET avatar_id = CASE avatar_key
           WHEN 'teacher-1' THEN 'teacher-avatar-1'
           WHEN 'teacher-2' THEN 'teacher-avatar-2'
           WHEN 'teacher-3' THEN 'teacher-avatar-3'
           WHEN 'teacher-4' THEN 'teacher-avatar-4'
           WHEN 'teacher-5' THEN 'teacher-avatar-5'
           WHEN 'teacher-6' THEN 'teacher-avatar-6'
           ELSE NULL
         END
         WHERE avatar_id IS NULL
           AND archived_at IS NULL
           AND avatar_key IN ('teacher-1', 'teacher-2', 'teacher-3', 'teacher-4', 'teacher-5', 'teacher-6')`,
      )
      .run();
  } else {
    await db.batch(
      Object.entries(DEFAULT_CLASSROOM_AVATAR_IDS_BY_CLASS_ID).map(([id, avatarId]) =>
        db
          .prepare(
            "UPDATE classes SET avatar_id = ? WHERE id = ? AND avatar_id IS NULL AND archived_at IS NULL",
          )
          .bind(avatarId, Number(id)),
      ),
    );
  }

  const needsLunchGroupColumn = !(classColumns.results ?? []).some(
    (column) => column.name === "lunch_group_id",
  );
  if (needsLunchGroupColumn) {
    await db
      .prepare(
        `ALTER TABLE classes
         ADD COLUMN lunch_group_id INTEGER NOT NULL DEFAULT ${DEFAULT_LUNCH_GROUP_ID}`,
      )
      .run();
  }

  await db
    .prepare(
      "CREATE UNIQUE INDEX IF NOT EXISTS classes_avatar_id_idx ON classes (avatar_id) WHERE avatar_id IS NOT NULL",
    )
    .run();
  await db
    .prepare(
      "CREATE INDEX IF NOT EXISTS classes_lunch_group_sort_idx ON classes (lunch_group_id, sort_order)",
    )
    .run();

  const pointEventColumns = await db
    .prepare("PRAGMA table_info(point_events)")
    .all<{ name: string }>();
  if (!(pointEventColumns.results ?? []).some((column) => column.name === "undone_at")) {
    await db.prepare("ALTER TABLE point_events ADD COLUMN undone_at TEXT").run();
  }
  await db
    .prepare(
      "CREATE INDEX IF NOT EXISTS point_events_active_created_at_idx ON point_events (undone_at, created_at)",
    )
    .run();

  const ceremonyColumns = await db
    .prepare("PRAGMA table_info(lunch_ceremony)")
    .all<{ name: string }>();
  if (!(ceremonyColumns.results ?? []).some((column) => column.name === "lunch_group_id")) {
    await db
      .prepare(
        `ALTER TABLE lunch_ceremony
         ADD COLUMN lunch_group_id INTEGER NOT NULL DEFAULT ${DEFAULT_LUNCH_GROUP_ID}`,
      )
      .run();
  }

  await db
    .prepare(
      `INSERT OR IGNORE INTO beary_group_state
         (lunch_group_id, stage, day_start, day_end, updated_at)
       SELECT ?, stage, day_start, day_end, updated_at
       FROM beary_state
       WHERE id = 1`,
    )
    .bind(DEFAULT_LUNCH_GROUP_ID)
    .run();

  const seeded = await db
    .prepare("SELECT COUNT(*) AS count FROM classes WHERE id BETWEEN 1 AND 6")
    .all<{ count: number }>();

  if (Number(seeded.results?.[0]?.count ?? 0) < SEED_CLASSES.length) {
    await db.batch(
      SEED_CLASSES.map((item) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO classes (id, name, mascot, avatar_id, color, shape, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
          )
          .bind(
            item.id,
            item.name,
            item.mascot,
            item.avatarId,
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
  bindings: SqlBinding[] = [],
) {
  const result = await boundStatement(db, sql, bindings).all<Row>();
  return result.results ?? [];
}

export async function queryOne<Row>(
  db: DatabaseBinding,
  sql: string,
  bindings: SqlBinding[] = [],
) {
  const rows = await queryAll<Row>(db, sql, bindings);
  return rows[0] ?? null;
}

export function prepare(
  db: DatabaseBinding,
  sql: string,
  bindings: SqlBinding[] = [],
) {
  return boundStatement(db, sql, bindings);
}
