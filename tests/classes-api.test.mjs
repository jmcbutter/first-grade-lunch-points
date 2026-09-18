import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("teacher-created classes use a protected API bounded per lunch group", async () => {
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
  assert.match(route, /validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(route, /createClass\(name, mascot, lunchGroupId\), 201/);
  assert.match(route, /export async function PATCH\(request: Request\)/);
  assert.match(route, /updateClass\(id, normalizedClassUpdate\(body, true\)\)/);

  assert.match(visuals, /export const MAX_CLASSROOMS_PER_GROUP = 12/);
  assert.match(visuals, /export const CLASSROOM_VISUAL_PRESETS/);
  assert.match(service, /Class details contain an unsupported field/);
  assert.match(service, /Choose an available classroom friend/);
  assert.match(service, /COALESCE\(MAX\(id\), 0\) \+ 1/);
  assert.match(service, /COALESCE\(MAX\(sort_order\), 0\) \+ 1/);
  assert.match(service, /duplicate\.name = \? COLLATE NOCASE/);
  assert.match(service, /duplicate\.mascot = \?/);
  assert.match(service, /A class with that name already exists/);
  assert.match(service, /That classroom friend is already in use/);
  assert.match(service, /WHERE lunch_group_id = \? AND archived_at IS NULL/);
  assert.match(service, /classrooms to one lunch group/);

  assert.match(pointsRoute, /body\.classIds\.length > MAX_CLASSROOMS_PER_GROUP/);
  assert.match(pointsRoute, /Choose between one and \$\{MAX_CLASSROOMS_PER_GROUP\} classes/);
});

test("classroom removal archives the roster entry without deleting star history", async () => {
  const [route, service, schema, migration, database, avatarStorage] = await Promise.all([
    readFile(new URL("../app/api/classes/[id]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0010_slimy_dracula.sql", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/database.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/classroom-avatar-storage.ts", import.meta.url), "utf8"),
  ]);

  assert.match(schema, /archivedAt: text\("archived_at"\)/);
  assert.match(migration, /ALTER TABLE `classes` ADD `archived_at` text/);
  assert.match(database, /ALTER TABLE classes ADD COLUMN archived_at TEXT/);
  assert.match(route, /export async function DELETE\(request: Request, context: RouteContext\)/);
  assert.equal((route.match(/await requireTeacher\(request\)/g) ?? []).length, 2);
  assert.match(route, /jsonResponse\(await archiveClass\(id\)\)/);

  const archiveStart = service.indexOf("export async function archiveClass");
  const archiveEnd = service.indexOf("export async function createClass", archiveStart);
  assert.ok(archiveStart >= 0 && archiveEnd > archiveStart);
  const archive = service.slice(archiveStart, archiveEnd);
  assert.match(archive, /SET archived_at = \?, avatar_id = NULL, updated_at = \?/);
  assert.match(archive, /WHERE id = \? AND archived_at IS NULL/);
  assert.doesNotMatch(archive, /DELETE FROM classes/);

  assert.match(service, /FROM classes\s+WHERE archived_at IS NULL\s+ORDER BY sort_order/);
  assert.ok(
    (service.match(/c\.archived_at IS NULL/g) ?? []).length >= 5,
    "score totals and activity should exclude archived classrooms",
  );
  assert.match(
    avatarStorage,
    /SELECT id, avatar_id AS avatarId[\s\S]*WHERE id = \? AND archived_at IS NULL/,
  );
});

test("teacher avatars are small D1 blobs with protected direct replacement and delivery", async () => {
  const [
    schema,
    migration,
    database,
    seeds,
    service,
    avatarStorage,
    avatarListRoute,
    avatarImageRoute,
    avatarUploadRoute,
    avatarPreparation,
    types,
  ] = await Promise.all([
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0009_woozy_true_believers.sql", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/database.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/default-classroom-avatars.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/classroom-avatar-storage.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/avatars/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/avatars/[id]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/classes/[id]/avatar/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/prepare-classroom-avatar.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-types.ts", import.meta.url), "utf8"),
  ]);

  assert.match(schema, /export const classroomAvatars = sqliteTable\(/);
  assert.match(schema, /"classroom_avatars"/);
  assert.match(schema, /imageData: blob\("image_data", \{ mode: "buffer" \}\)\.notNull\(\)/);
  assert.match(schema, /classroom_avatars_mime_type_check/);
  assert.match(schema, /classroom_avatars_byte_size_check/);
  assert.match(schema, /avatarId: text\("avatar_id"\)\.references\(\(\) => classroomAvatars\.id/);
  assert.match(schema, /uniqueIndex\("classes_avatar_id_idx"\)/);
  assert.match(migration, /CREATE TABLE `classroom_avatars`/);
  assert.match(migration, /`image_data` blob NOT NULL/);
  assert.match(
    migration,
    /ALTER TABLE `classes` ADD `avatar_id` text REFERENCES classroom_avatars\(id\) ON DELETE SET NULL/,
  );
  assert.doesNotMatch(
    migration,
    /UPDATE `classes`/,
    "the migration cannot assign foreign keys before bootstrap seeds avatar rows",
  );
  assert.match(
    migration,
    /CREATE UNIQUE INDEX `classes_avatar_id_idx`[\s\S]*WHERE "classes"\."avatar_id" is not null/,
  );

  const seedImages = [...seeds.matchAll(/base64: "([A-Za-z0-9+/=]+)"/g)]
    .map((match) => Buffer.from(match[1], "base64"));
  assert.equal(seedImages.length, 6, "all six original teacher avatars should seed D1");
  for (const image of seedImages) {
    assert.ok(image.byteLength > 1 && image.byteLength < 20_000);
    assert.equal(image.subarray(0, 4).toString("ascii"), "RIFF");
    assert.equal(image.subarray(8, 12).toString("ascii"), "WEBP");
  }
  for (let avatarNumber = 1; avatarNumber <= 6; avatarNumber += 1) {
    await assert.rejects(
      readFile(
        new URL(`../public/teacher-avatar-${avatarNumber}.png`, import.meta.url),
      ),
      (error) => error?.code === "ENOENT",
    );
  }

  assert.match(database, /CREATE TABLE IF NOT EXISTS classroom_avatars/);
  assert.match(database, /DEFAULT_CLASSROOM_AVATARS\.map/);
  assert.match(database, /INSERT OR IGNORE INTO classroom_avatars/);
  assert.match(
    database,
    /WHERE NOT EXISTS \([\s\S]*SELECT 1 FROM classes WHERE id = \?[\s\S]*avatar_id IS NULL OR avatar_id = \?/,
    "a deleted starter avatar must not be re-seeded after its classroom has a replacement",
  );
  assert.match(database, /PRAGMA table_info\(classes\)/);
  assert.match(database, /const needsAvatarIdColumn =/);
  assert.match(
    database,
    /ALTER TABLE classes ADD COLUMN avatar_id TEXT REFERENCES classroom_avatars\(id\)/,
  );
  assert.match(
    database,
    /INSERT OR IGNORE INTO classroom_avatars[\s\S]*SET avatar_id = CASE avatar_key/,
  );
  assert.match(
    database,
    /CREATE UNIQUE INDEX IF NOT EXISTS classes_avatar_id_idx[\s\S]*WHERE avatar_id IS NOT NULL/,
  );

  assert.match(service, /avatar_id AS avatarId/);
  assert.match(service, /avatarId: classroom\.avatarId/);
  assert.match(service, /const allowedKeys = new Set\(\["name", "lunchGroupId"\]\)/);
  assert.doesNotMatch(service, /normalizedAvatarId\(body\.avatarId\)/);
  assert.doesNotMatch(service, /Choose a picture from the avatar library/);
  assert.doesNotMatch(service, /swappedWithId/);
  assert.doesNotMatch(service, /listClassroomAvatars/);

  assert.match(avatarStorage, /MAX_MULTIPART_BYTES/);
  assert.match(avatarStorage, /request\.body\.getReader\(\)/);
  assert.match(avatarStorage, /avatar\.size > CLASSROOM_AVATAR_MAX_BYTES/);
  assert.match(avatarStorage, /String\.fromCharCode\(\.\.\.bytes\.subarray\(8, 12\)\) === "WEBP"/);
  assert.match(avatarStorage, /\["VP8 ", "VP8L", "VP8X"\]\.includes\(imageChunk\)/);
  assert.match(avatarStorage, /CLASSROOM_AVATAR_STORAGE_LIMIT/);
  assert.match(avatarStorage, /export async function replaceClassroomAvatar/);
  assert.match(avatarStorage, /SELECT id, avatar_id AS avatarId/);
  assert.match(avatarStorage, /!classroom\.avatarId[\s\S]*avatarCount/);
  assert.match(avatarStorage, /crypto\.randomUUID\(\)/);
  assert.match(avatarStorage, /INSERT INTO classroom_avatars/);
  assert.match(avatarStorage, /UPDATE classes SET avatar_id = \?, updated_at = \? WHERE id = \? AND archived_at IS NULL/);
  assert.match(
    avatarStorage,
    /DELETE FROM classroom_avatars[\s\S]*WHERE id = \?[\s\S]*NOT EXISTS \([\s\S]*SELECT 1 FROM classes WHERE avatar_id = \?/,
  );
  assert.match(avatarStorage, /await db\.batch\(statements\)/);
  assert.match(avatarListRoute, /await requireTeacher\(request\)/);
  assert.match(avatarImageRoute, /await requireAppAccess\(request\)/);
  assert.match(avatarImageRoute, /private, no-cache/);
  assert.match(avatarImageRoute, /request\.headers\.get\("if-none-match"\) === etag/);
  assert.match(avatarUploadRoute, /await requireTeacher\(request\)/);
  assert.match(avatarUploadRoute, /readClassroomAvatarUpload\(request\)/);
  assert.match(avatarUploadRoute, /replaceClassroomAvatar\(classId, bytes\)/);
  assert.match(avatarPreparation, /createImageBitmap\(file, \{ imageOrientation: "from-image" \}\)/);
  assert.match(avatarPreparation, /Math\.min\(image\.width, image\.height\)/);
  assert.match(avatarPreparation, /canvas\.toBlob\(resolve, CLASSROOM_AVATAR_MIME_TYPE, quality\)/);
  assert.match(types, /export type LunchClass = \{[\s\S]*avatarId\?: string \| null/);
  assert.match(types, /export type ActivityItem = \{[\s\S]*avatarId\?: string \| null/);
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
  assert.match(route, /validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(route, /jsonResponse\(await endLunch\(lunchGroupId\)\)/);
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
  assert.match(route, /const allowedKeys = new Set\(\["expectedTotal", "lunchGroupId"\]\)/);
  assert.match(route, /validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(
    route,
    /resetToday\([\s\S]*validExpectedTotal\(body\.expectedTotal\),[\s\S]*lunchGroupId/,
  );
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
