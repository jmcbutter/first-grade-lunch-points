import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("the three fixed lunch groups migrate existing classrooms into Kindergarten", async () => {
  const [groups, schema, migration, database] = await Promise.all([
    readFile(new URL("../app/lunch-groups.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0008_good_wallflower.sql", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/database.ts", import.meta.url), "utf8"),
  ]);

  assert.match(groups, /\{ id: 1, name: "Kindergarten" \}/);
  assert.match(groups, /\{ id: 2, name: "1st Grade" \}/);
  assert.match(groups, /\{ id: 3, name: "2nd Grade" \}/);
  assert.match(groups, /DEFAULT_LUNCH_GROUP_ID = LUNCH_GROUPS\[0\]\.id/);

  assert.match(schema, /export const lunchGroups = sqliteTable\(\s*"lunch_groups"/);
  assert.match(schema, /export const lunchGroupState = sqliteTable\(\s*"lunch_group_state"/);
  assert.match(schema, /activeLunchGroupId: integer\("active_lunch_group_id"\)/);
  assert.match(schema, /lunchGroupId: integer\("lunch_group_id"\)[\s\S]*\.default\(1\)/);
  assert.match(schema, /undoneAt: text\("undone_at"\)/);

  const groupsCreatedAt = migration.indexOf("CREATE TABLE `lunch_groups`");
  const classesAlteredAt = migration.indexOf("ALTER TABLE `classes`");
  assert.ok(groupsCreatedAt >= 0 && classesAlteredAt > groupsCreatedAt);
  assert.match(migration, /\(1, 'Kindergarten', 1\)[\s\S]*\(2, '1st Grade', 2\)[\s\S]*\(3, '2nd Grade', 3\)/);
  assert.match(migration, /ALTER TABLE `classes` ADD `lunch_group_id` integer DEFAULT 1 NOT NULL/);
  assert.match(migration, /INSERT INTO `lunch_group_state` \(`id`, `active_lunch_group_id`\) VALUES \(1, 1\)/);

  assert.match(database, /PRAGMA table_info\(classes\)/);
  assert.match(database, /ALTER TABLE classes[\s\S]*ADD COLUMN lunch_group_id INTEGER NOT NULL DEFAULT/);
  assert.match(database, /PRAGMA table_info\(point_events\)/);
  assert.match(database, /ALTER TABLE point_events ADD COLUMN undone_at TEXT/);
  assert.match(database, /INSERT OR IGNORE INTO beary_group_state[\s\S]*FROM beary_state/);
});

test("group-scoped APIs accept the teacher selection without changing the kid board", async () => {
  const [
    route,
    leaderboardRoute,
    pointsRoute,
    endRoute,
    resetRoute,
    classesRoute,
    classRoute,
    service,
  ] = await Promise.all([
    readFile(new URL("../app/api/lunch-groups/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/leaderboard/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/points/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/lunch/end/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/points/reset-today/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/classes/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/classes/[id]/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /export async function GET\(request: Request\)/);
  assert.match(route, /export async function PATCH\(request: Request\)/);
  assert.equal((route.match(/await requireTeacher\(request\)/g) ?? []).length, 2);
  assert.match(route, /hasKidBoardGroup \? body\.kidBoardLunchGroupId : body\.activeLunchGroupId/);
  assert.match(route, /const hasLegacyActiveGroup/);
  assert.match(route, /setKidBoardLunchGroup\(lunchGroupId\)/);
  assert.match(leaderboardRoute, /searchParams\.get\(\s*"lunchGroupId"/);
  assert.match(leaderboardRoute, /getLeaderboard\(lunchGroupId\)/);
  assert.match(pointsRoute, /validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(pointsRoute, /body\.lunchGroupId === undefined/);
  assert.match(pointsRoute, /awardPoints\(classIds, lunchGroupId\)/);
  assert.match(endRoute, /validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(endRoute, /endLunch\(lunchGroupId\)/);
  assert.match(resetRoute, /validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(resetRoute, /resetToday\([\s\S]*lunchGroupId/);
  assert.match(classesRoute, /validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(classesRoute, /createClass\(name, mascot, lunchGroupId\)/);
  assert.match(classRoute, /normalizedClassUpdate\(body\)/);
  assert.match(service, /const allowedKeys = new Set\(\["name", "lunchGroupId"\]\)/);
  assert.match(service, /update\.lunchGroupId = validLunchGroupId\(body\.lunchGroupId\)/);
  assert.match(service, /async function resolveLunchGroupId\([\s\S]*kidBoardLunchGroupId\(db\)/);

  const leaderboard = service.slice(
    service.indexOf("export async function getLeaderboard"),
    service.indexOf("export function normalizedBearyThresholds"),
  );
  assert.match(leaderboard, /WHERE lunch_group_id = \?/);
  assert.match(leaderboard, /c\.lunch_group_id = \?/);
  assert.match(leaderboard, /pe\.undone_at IS NULL/);
  assert.match(leaderboard, /activeLunchGroupId: lunchGroupId/);

  const award = service.slice(
    service.indexOf("export async function awardPoints"),
    service.indexOf("export async function endLunch"),
  );
  assert.match(award, /awardPoints\([\s\S]*requestedLunchGroupId\?: number/);
  assert.match(award, /resolveLunchGroupId\(db, requestedLunchGroupId\)/);
  assert.match(award, /WHERE lunch_group_id = \?[\s\S]*archived_at IS NULL[\s\S]*AND id IN/);
  assert.match(award, /Choose classrooms from the selected lunch group/);

  const ending = service.slice(
    service.indexOf("export async function endLunch"),
    service.indexOf("export function validBatchId"),
  );
  assert.match(ending, /c\.lunch_group_id = \?/);
  assert.match(ending, /lunch_group_id = excluded\.lunch_group_id/);

  const reset = service.slice(
    service.indexOf("export async function resetToday"),
    service.indexOf("export function validResetAllConfirmation"),
  );
  assert.match(reset, /UPDATE point_events/);
  assert.match(reset, /SELECT id FROM classes[\s\S]*WHERE lunch_group_id = \? AND archived_at IS NULL/);
  assert.match(reset, /active_class\.lunch_group_id = \?/);
  assert.doesNotMatch(reset, /UPDATE point_batches\s+SET undone_at/);

  const activity = service.slice(service.indexOf("export async function getRecentActivity"));
  assert.match(activity, /c\.lunch_group_id = \?/);
  assert.match(activity, /pe\.undone_at IS NULL/);
});

test("the teacher and kid board choose lunch groups independently", async () => {
  const [teacher, board, live, types, styles] = await Promise.all([
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-types.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(teacher, /className="lunch-group-switcher"/);
  assert.match(teacher, /Choose the teacher lunch group/);
  assert.match(teacher, /Choose the kid board lunch group/);
  assert.match(teacher, /const \[kidBoardLunchGroupId, setKidBoardLunchGroupId\]/);
  assert.match(teacher, /fetch\(`\/api\/leaderboard\?lunchGroupId=\$\{lunchGroupId\}`/);
  const teacherSwitch = teacher.slice(
    teacher.indexOf("async function switchLunchGroup"),
    teacher.indexOf("async function switchKidBoardLunchGroup"),
  );
  assert.doesNotMatch(teacherSwitch, /fetch\("\/api\/lunch-groups"/);
  assert.doesNotMatch(teacherSwitch, /lunch-group-changed/);
  const kidBoardSwitch = teacher.slice(
    teacher.indexOf("async function switchKidBoardLunchGroup"),
    teacher.indexOf("function toggleClass"),
  );
  assert.match(kidBoardSwitch, /fetch\("\/api\/lunch-groups", \{/);
  assert.match(kidBoardSwitch, /JSON\.stringify\(\{ kidBoardLunchGroupId: lunchGroupId \}\)/);
  assert.match(kidBoardSwitch, /announceLunchStarsChange\("lunch-group-changed"\)/);
  assert.match(teacher, /Teacher only\. The kid board stays on/);
  assert.match(teacher, /Kid board showing/);
  assert.match(teacher, /<details className="classroom-settings">/);
  assert.match(teacher, /Add, edit, or remove classrooms in \{activeLunchGroup\.name\}/);
  assert.match(teacher, /classes=\{classes\}/);
  assert.match(teacher, /\{classes\.map\(\(classroom\) => \(/);
  assert.match(teacher, /<AddClassroomButton/);
  assert.doesNotMatch(teacher, /Lunch group assignments|lunch-group-assignments|assignClassToLunchGroup/);
  assert.doesNotMatch(teacherSwitch, /kid board/iu);

  assert.match(types, /lunchGroups: LunchGroup\[\]/);
  assert.match(types, /activeLunchGroupId: LunchGroup\["id"\]/);
  assert.match(live, /"lunch-group-changed"/);
  assert.match(board, /fetch\("\/api\/leaderboard", \{/);
  assert.match(board, /<strong>\{activeLunchGroup\.name\} Lunch Stars<\/strong>/);
  assert.match(board, /No classrooms in \{activeLunchGroup\.name\} yet/);
  assert.match(board, /const groupChanged = activeLunchGroupIdRef\.current/);
  assert.match(board, /groupChanged[\s\S]*type: "SNAP"/);
  assert.match(styles, /\.lunch-group-switcher\s*\{/);
  assert.doesNotMatch(styles, /\.lunch-group-assignment-list\s*\{/);
  assert.doesNotMatch(board, /className="scoreboard-group"/);
});
