import { sql } from "drizzle-orm";
import {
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
  (table) => [uniqueIndex("classes_sort_order_idx").on(table.sortOrder)],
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
