import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const classes = sqliteTable(
  "classes",
  {
    id: integer("id").primaryKey(),
    name: text("name").notNull(),
    mascot: text("mascot").notNull(),
    avatarKey: text("avatar_key"),
    color: text("color").notNull(),
    shape: text("shape").notNull(),
    sortOrder: integer("sort_order").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    uniqueIndex("classes_sort_order_idx").on(table.sortOrder),
    uniqueIndex("classes_avatar_key_idx")
      .on(table.avatarKey)
      .where(sql`${table.avatarKey} is not null`),
  ],
);

export const bearySettings = sqliteTable(
  "beary_settings",
  {
    id: integer("id").primaryKey(),
    toddler: integer("toddler").notNull().default(10),
    kid: integer("kid").notNull().default(20),
    teen: integer("teen_threshold").notNull().default(30),
    adult: integer("adult").notNull().default(40),
    swole: integer("swole").notNull().default(50),
    dailyDropLimit: integer("daily_drop_limit").notNull().default(0),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    check("beary_settings_singleton_check", sql`${table.id} = 1`),
    check(
      "beary_settings_thresholds_check",
      sql`${table.toddler} BETWEEN 1 AND 999
          AND ${table.kid} BETWEEN 1 AND 999
          AND ${table.teen} BETWEEN 1 AND 999
          AND ${table.adult} BETWEEN 1 AND 999
          AND ${table.swole} BETWEEN 1 AND 999
          AND ${table.toddler} < ${table.kid}
          AND ${table.kid} < ${table.teen}
          AND ${table.teen} < ${table.adult}
          AND ${table.adult} < ${table.swole}`,
    ),
    check(
      "beary_settings_daily_drop_limit_check",
      sql`${table.dailyDropLimit} BETWEEN 0 AND 999`,
    ),
  ],
);

export const bearyState = sqliteTable(
  "beary_state",
  {
    id: integer("id").primaryKey(),
    stage: text("stage").notNull().default("baby"),
    dayStart: text("day_start").notNull(),
    dayEnd: text("day_end").notNull(),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    check("beary_state_singleton_check", sql`${table.id} = 1`),
    check(
      "beary_state_stage_check",
      sql`${table.stage} IN ('baby', 'toddler', 'kid', 'teen', 'adult', 'swole')`,
    ),
    check("beary_state_day_window_check", sql`${table.dayStart} < ${table.dayEnd}`),
  ],
);

export const pointBatches = sqliteTable(
  "point_batches",
  {
    id: text("id").primaryKey(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    undoneAt: text("undone_at"),
  },
  (table) => [
    index("point_batches_active_created_at_idx").on(
      table.undoneAt,
      table.createdAt,
    ),
  ],
);

export const pointEvents = sqliteTable(
  "point_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    batchId: text("batch_id")
      .notNull()
      .references(() => pointBatches.id, { onDelete: "cascade" }),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "restrict" }),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    uniqueIndex("point_events_batch_class_idx").on(
      table.batchId,
      table.classId,
    ),
    index("point_events_created_at_idx").on(table.createdAt),
    index("point_events_class_created_at_idx").on(
      table.classId,
      table.createdAt,
    ),
  ],
);

export const loginAttempts = sqliteTable("login_attempts", {
  key: text("key").primaryKey(),
  failedCount: integer("failed_count").notNull(),
  windowStarted: integer("window_started").notNull(),
  lockedUntil: integer("locked_until"),
});
