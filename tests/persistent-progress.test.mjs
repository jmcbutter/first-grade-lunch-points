import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { leaderboardWindow } from "../lib/server/chicago-time.ts";

test("Beary retains his starting stage and partial stars across midnight, weekends and months", async () => {
  const source = await readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8");
  const resolver = source.slice(source.indexOf("async function resolveBearyProgress("), source.indexOf("export async function getLeaderboard"));
  const js = ts.transpileModule(resolver, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const state = { stage: "kid", dayStart: "2026-10-30T05:00:00.000Z" };
  const writes = [];
  const events = ["2026-10-30T18:00:00.000Z", "2026-10-30T18:01:00.000Z"];
  const resolve = new Function("prepare", "queryOne", "currentBearyDay", "activePointTotal", "isBearyStage", "bearyStageProgressFrom", `${js}; return resolveBearyProgress;`)(
    (_db, sql) => ({ run: async () => writes.push(sql) }),
    async () => state,
    window => window.today,
    async (_db, group, range) => {
      assert.equal(group, 2);
      return events.filter(at => at >= range.start && at < range.end).length;
    },
    stage => stage === "kid",
    (stage, earned) => ({ stage, earned }),
  );
  for (const now of ["2026-10-31T04:59:59.000Z", "2026-10-31T05:00:00.000Z", "2026-11-02T18:00:00.000Z"]) {
    assert.deepEqual(await resolve({}, 2, leaderboardWindow(new Date(now)), {}), { stage: "kid", earned: 2 });
  }
  events.push("2026-11-02T18:01:00.000Z");
  assert.deepEqual(await resolve({}, 2, leaderboardWindow(new Date("2026-11-02T18:02:00.000Z")), {}), { stage: "kid", earned: 3 });
  assert.ok(writes.every(sql => sql.includes("INSERT OR IGNORE")), "reading a new day must never advance or downgrade the saved state");
});
