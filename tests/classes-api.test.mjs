import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("teacher-created classes use a protected and bounded API", async () => {
  const [route, service, pointsRoute, visuals] = await Promise.all([
    readFile(new URL("../app/api/classes/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/points/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/classroom-visuals.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /export async function POST\(request: Request\)/);
  assert.match(route, /await requireTeacher\(request\)/);
  assert.match(route, /normalizedClassName\(body\.name\)/);
  assert.match(route, /normalizedClassMascot\(body\)/);
  assert.match(route, /createClass\(name, mascot\), 201/);
  assert.match(route, /export async function PATCH\(request: Request\)/);
  assert.match(route, /updateClass\(id, normalizedClassUpdate\(body, true\)\)/);

  assert.match(visuals, /export const MAX_CLASSROOMS = 12/);
  assert.match(visuals, /export const CLASSROOM_VISUAL_PRESETS/);
  assert.match(service, /Class details contain an unsupported field/);
  assert.match(service, /Choose an available classroom friend/);
  assert.match(service, /COALESCE\(MAX\(id\), 0\) \+ 1/);
  assert.match(service, /COALESCE\(MAX\(sort_order\), 0\) \+ 1/);
  assert.match(service, /duplicate\.name = \? COLLATE NOCASE/);
  assert.match(service, /duplicate\.mascot = \?/);
  assert.match(service, /A class with that name already exists/);
  assert.match(service, /That classroom friend is already in use/);

  assert.match(pointsRoute, /body\.classIds\.length > MAX_CLASSROOMS/);
  assert.match(pointsRoute, /Choose between one and \$\{MAX_CLASSROOMS\} classes/);
});

test("teacher avatars are catalog-backed, persisted, and safely swapped", async () => {
  const [
    catalog,
    schema,
    migration,
    database,
    service,
    classRoute,
    classIdRoute,
    types,
  ] = await Promise.all([
    readFile(new URL("../app/classroom-avatars.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0002_flawless_tempest.sql", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/database.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/classes/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/classes/[id]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-types.ts", import.meta.url), "utf8"),
  ]);

  assert.match(catalog, /export const CLASSROOM_AVATAR_OPTIONS = \[/);
  for (let avatarNumber = 1; avatarNumber <= 6; avatarNumber += 1) {
    assert.match(
      catalog,
      new RegExp(`key: "teacher-${avatarNumber}"[\\s\\S]*?src: "/teacher-avatar-${avatarNumber}\\.png"`),
    );
    assert.match(
      catalog,
      new RegExp(`${avatarNumber}: "teacher-${avatarNumber}"`),
    );
    assert.match(
      migration,
      new RegExp(`WHEN ${avatarNumber} THEN 'teacher-${avatarNumber}'`),
    );
  }
  assert.match(catalog, /classroomAvatarOption\(key: string \| null \| undefined\)/);

  assert.match(schema, /avatarKey: text\("avatar_key"\),/);
  assert.doesNotMatch(schema, /avatarKey: text\("avatar_key"\)\.notNull/);
  assert.match(schema, /uniqueIndex\("classes_avatar_key_idx"\)/);
  assert.match(schema, /where\(sql`\$\{table\.avatarKey\} is not null`\)/);
  assert.match(migration, /ALTER TABLE `classes` ADD `avatar_key` text/);
  assert.match(migration, /WHERE `id` BETWEEN 1 AND 6[\s\S]*`avatar_key` IS NULL/);
  assert.match(
    migration,
    /CREATE UNIQUE INDEX `classes_avatar_key_idx`[\s\S]*WHERE "classes"\."avatar_key" is not null/,
  );

  assert.match(database, /PRAGMA table_info\(classes\)/);
  assert.match(database, /const needsAvatarColumn =/);
  assert.match(database, /ALTER TABLE classes ADD COLUMN avatar_key TEXT/);
  assert.match(database, /INITIAL_AVATAR_KEYS_BY_CLASS_ID/);
  assert.match(
    database,
    /UPDATE classes SET avatar_key = \? WHERE id = \? AND avatar_key IS NULL/,
  );
  assert.match(
    database,
    /CREATE UNIQUE INDEX IF NOT EXISTS classes_avatar_key_idx[\s\S]*WHERE avatar_key IS NOT NULL/,
  );

  assert.match(service, /avatar_key AS avatarKey/);
  assert.match(service, /avatarKey: classroom\.avatarKey/);
  assert.match(service, /const allowedKeys = new Set\(\["name", "avatarKey", "lunchGroupId"\]\)/);
  assert.match(service, /body\.avatarKey === null/);
  assert.match(service, /classroomAvatarOption\(body\.avatarKey\.normalize/);
  assert.match(service, /Choose a picture from the avatar library/);
  assert.match(service, /SELECT id FROM classes WHERE avatar_key = \? AND id != \?/);
  assert.match(
    service,
    /UPDATE classes SET avatar_key = NULL, updated_at = \? WHERE id IN \(\?, \?\)/,
  );
  assert.match(service, /await db\.batch\(statements\)/);
  assert.match(service, /swappedWithId: avatarOwner \? Number\(avatarOwner\.id\) : null/);
  assert.match(
    service,
    /updatedClassIds: avatarOwner[\s\S]*\[id, Number\(avatarOwner\.id\)\][\s\S]*\[id\]/,
  );

  for (const route of [classRoute, classIdRoute]) {
    assert.match(route, /await requireTeacher\(request\)/);
    assert.match(route, /normalizedClassUpdate\(body/);
    assert.match(route, /updateClass\(id,/);
  }
  assert.match(types, /export type LunchClass = \{[\s\S]*avatarKey\?: string \| null/);
  assert.match(types, /export type ActivityItem = \{[\s\S]*avatarKey\?: string \| null/);
});

test("end lunch is protected, tie-aware, durable, and safe to retry", async () => {
  const [route, service, timing, schema, database, migration] = await Promise.all([
    readFile(new URL("../app/api/lunch/end/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-end-timing.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/database.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0007_sleepy_black_cat.sql", import.meta.url), "utf8"),
  ]);

  assert.match(route, /export async function POST\(request: Request\)/);
  assert.match(route, /await requireTeacher\(request\)/);
  assert.match(route, /jsonResponse\(await endLunch\(\)\)/);
  assert.match(schema, /export const lunchCeremony = sqliteTable\(\s*"lunch_ceremony"/);
  assert.match(schema, /lunch_ceremony_singleton_check[\s\S]*table\.id\} = 1/);
  assert.match(schema, /lunch_ceremony_timing_check/);
  assert.match(database, /CREATE TABLE IF NOT EXISTS lunch_ceremony/);
  assert.match(migration, /CREATE TABLE `lunch_ceremony`/);

  const endStart = service.indexOf("export async function endLunch");
  const endEnd = service.indexOf("export function validBatchId", endStart);
  assert.ok(endStart >= 0 && endEnd > endStart, "endLunch service should be present");
  const endSource = service.slice(endStart, endEnd);
  assert.match(endSource, /WHERE id = 1 AND lunch_group_id = \? AND ends_at > \?/);
  assert.match(endSource, /existingQuestionDuration <= LUNCH_CEREMONY_QUESTION_MS/);
  assert.match(endSource, /alreadyRunning: true/);
  assert.match(endSource, /const \{ today \} = leaderboardWindow\(now\)/);
  assert.match(
    endSource,
    /WHERE pb\.undone_at IS NULL[\s\S]*pe\.undone_at IS NULL[\s\S]*c\.lunch_group_id = \?[\s\S]*pe\.created_at >= \?[\s\S]*pe\.created_at < \?[\s\S]*\[lunchGroupId, today\.start, today\.end\]/,
  );
  assert.match(timing, /LUNCH_CEREMONY_QUESTION_MS = 3_000/);
  assert.match(timing, /LUNCH_CEREMONY_WINNERS_MS = 15_000/);
  assert.match(endSource, /filter\(\(row\) => count\(row\.total\) === topScore\)/);
  assert.match(endSource, /Award at least one star before ending lunch\./);
  assert.match(endSource, /ON CONFLICT\(id\) DO UPDATE SET/);
  assert.match(endSource, /JSON\.stringify\(winnerClassIds\)/);
});

test("today reset is protected, bounded to Central time, and audit preserving", async () => {
  const [route, service] = await Promise.all([
    readFile(new URL("../app/api/points/reset-today/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /export async function POST\(request: Request\)/);
  assert.match(route, /await requireTeacher\(request\)/);
  assert.match(route, /const allowedKeys = new Set\(\["expectedTotal"\]\)/);
  assert.match(route, /resetToday\(validExpectedTotal\(body\.expectedTotal\)\)/);
  assert.match(service, /export function validExpectedTotal\(value: unknown\)/);
  assert.match(service, /Number\.isSafeInteger\(value\)/);

  const resetStart = service.indexOf("export async function resetToday");
  const resetEnd = service.indexOf("export function validResetAllConfirmation", resetStart);
  assert.ok(resetStart >= 0 && resetEnd > resetStart, "resetToday service should be present");
  const resetSource = service.slice(resetStart, resetEnd);
  assert.match(resetSource, /const \{ today \} = leaderboardWindow\(now\)/);
  assert.match(resetSource, /UPDATE point_events[\s\S]*SET undone_at = \?/);
  assert.match(
    resetSource,
    /WHERE undone_at IS NULL[\s\S]*created_at >= \?[\s\S]*created_at < \?/,
  );
  assert.match(resetSource, /expectedTotal/);
  assert.match(resetSource, /remainingTotal !== 0/);
  assert.match(resetSource, /expectedTotal > 0 && resetEvents\.length === 0/);
  assert.match(resetSource, /active_class\.lunch_group_id = \?/);
  assert.match(resetSource, /active_event\.undone_at IS NULL/);
  assert.match(resetSource, /Today’s stars changed\. Review the new total before resetting\./);
  assert.match(resetSource, /resetCount: expectedTotal/);
  assert.doesNotMatch(resetSource, /DELETE\s+FROM/iu);
});

test("all-star reset is protected, explicit, atomic, and audit preserving", async () => {
  const [route, service] = await Promise.all([
    readFile(new URL("../app/api/points/reset-all/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /export async function POST\(request: Request\)/);
  assert.match(route, /await requireTeacher\(request\)/);
  assert.match(route, /const allowedKeys = new Set\(\["confirmation"\]\)/);
  assert.match(route, /validResetAllConfirmation\(body\.confirmation\)/);
  assert.match(route, /resetAllStars\(\)/);
  assert.match(service, /value !== "RESET ALL STARS"/);

  const resetStart = service.indexOf("export async function resetAllStars");
  const resetEnd = service.indexOf("export async function getRecentActivity", resetStart);
  assert.ok(resetStart >= 0 && resetEnd > resetStart, "resetAllStars service should be present");
  const resetSource = service.slice(resetStart, resetEnd);
  assert.match(resetSource, /const \{ today \} = leaderboardWindow\(now\)/);
  assert.match(resetSource, /SELECT COUNT\(\*\) AS total[\s\S]*WHERE pb\.undone_at IS NULL/);
  assert.match(resetSource, /await db\.batch\(\[/);
  assert.match(resetSource, /UPDATE point_batches[\s\S]*SET undone_at = \?[\s\S]*WHERE undone_at IS NULL/);
  assert.match(resetSource, /INSERT INTO beary_state[\s\S]*VALUES \(1, 'baby'/);
  assert.match(resetSource, /ON CONFLICT\(id\) DO UPDATE SET[\s\S]*stage = 'baby'/);
  assert.match(resetSource, /resetCount/);
  assert.doesNotMatch(resetSource, /DELETE\s+FROM/iu);
});
