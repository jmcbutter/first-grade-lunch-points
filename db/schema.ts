import { sql } from "drizzle-orm";
import {
  blob,
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const classroomAvatars = sqliteTable(
  "classroom_avatars",
  {
    id: text("id").primaryKey(),
    mimeType: text("mime_type").notNull(),
    imageData: blob("image_data", { mode: "buffer" }).notNull(),
    byteSize: integer("byte_size").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    check(
      "classroom_avatars_mime_type_check",
      sql`${table.mimeType} = 'image/webp'`,
    ),
    check(
      "classroom_avatars_byte_size_check",
      sql`${table.byteSize} BETWEEN 1 AND 262144`,
    ),
  ],
);

export const lunchGroups = sqliteTable(
  "lunch_groups",
  {
    id: integer("id").primaryKey(),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("lunch_groups_name_idx").on(table.name),
    uniqueIndex("lunch_groups_sort_order_idx").on(table.sortOrder),
  ],
);

export const lunchGroupState = sqliteTable(
  "lunch_group_state",
  {
    id: integer("id").primaryKey(),
    activeLunchGroupId: integer("active_lunch_group_id")
      .notNull()
      .default(1)
      .references(() => lunchGroups.id, { onDelete: "restrict" }),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    check("lunch_group_state_singleton_check", sql`${table.id} = 1`),
  ],
);

export const classes = sqliteTable(
  "classes",
  {
    id: integer("id").primaryKey(),
    name: text("name").notNull(),
    mascot: text("mascot").notNull(),
    lunchGroupId: integer("lunch_group_id")
      .notNull()
      .default(1),
    avatarId: text("avatar_id").references(() => classroomAvatars.id, {
      onDelete: "set null",
    }),
    // Retained for the staged migration from the original static avatar catalog.
    legacyAvatarKey: text("avatar_key"),
    color: text("color").notNull(),
    shape: text("shape").notNull(),
    sortOrder: integer("sort_order").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    archivedAt: text("archived_at"),
  },
  (table) => [
    uniqueIndex("classes_sort_order_idx").on(table.sortOrder),
    index("classes_lunch_group_sort_idx").on(
      table.lunchGroupId,
      table.sortOrder,
    ),
    uniqueIndex("classes_avatar_key_idx")
      .on(table.legacyAvatarKey)
      .where(sql`${table.legacyAvatarKey} is not null`),
    uniqueIndex("classes_avatar_id_idx")
      .on(table.avatarId)
      .where(sql`${table.avatarId} is not null`),
  ],
);

export const themeSettings = sqliteTable(
  "theme_settings",
  {
    id: integer("id").primaryKey(),
    seasonalTheme: text("seasonal_theme").notNull().default("everyday"),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    check("theme_settings_singleton_check", sql`${table.id} = 1`),
    check(
      "theme_settings_seasonal_theme_check",
      sql`${table.seasonalTheme} IN ('everyday', 'fall-leaves', 'fall-pumpkins', 'fall-foliage')`,
    ),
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
    swoleBeary: text("swole_beary").notNull().default("classic"),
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
    check(
      "beary_settings_swole_beary_check",
      sql`${table.swoleBeary} IN ('classic', 'cheer', 'band', 'football')`,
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

export const bearyGroupState = sqliteTable(
  "beary_group_state",
  {
    lunchGroupId: integer("lunch_group_id")
      .primaryKey()
      .references(() => lunchGroups.id, { onDelete: "cascade" }),
    stage: text("stage").notNull().default("baby"),
    dayStart: text("day_start").notNull(),
    dayEnd: text("day_end").notNull(),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  },
  (table) => [
    check(
      "beary_group_state_stage_check",
      sql`${table.stage} IN ('baby', 'toddler', 'kid', 'teen', 'adult', 'swole')`,
    ),
    check(
      "beary_group_state_day_window_check",
      sql`${table.dayStart} < ${table.dayEnd}`,
    ),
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
    undoneAt: text("undone_at"),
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
    index("point_events_active_created_at_idx").on(
      table.undoneAt,
      table.createdAt,
    ),
    index("point_events_class_created_at_idx").on(
      table.classId,
      table.createdAt,
    ),
  ],
);

export const lunchCeremony = sqliteTable(
  "lunch_ceremony",
  {
    id: integer("id").primaryKey(),
    lunchGroupId: integer("lunch_group_id")
      .notNull()
      .default(1),
    triggeredAt: text("triggered_at").notNull(),
    revealAt: text("reveal_at").notNull(),
    endsAt: text("ends_at").notNull(),
    winnerClassIds: text("winner_class_ids").notNull(),
  },
  (table) => [
    check("lunch_ceremony_singleton_check", sql`${table.id} = 1`),
    check(
      "lunch_ceremony_timing_check",
      sql`${table.triggeredAt} < ${table.revealAt} AND ${table.revealAt} < ${table.endsAt}`,
    ),
  ],
);

export const loginAttempts = sqliteTable("login_attempts", {
  key: text("key").primaryKey(),
  failedCount: integer("failed_count").notNull(),
  windowStarted: integer("window_started").notNull(),
  lockedUntil: integer("locked_until"),
});
