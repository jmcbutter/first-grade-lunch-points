import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { leaderboardWindow } from "../lib/server/chicago-time.ts";

const hoursIn = ({ start, end }) =>
  (Date.parse(end) - Date.parse(start)) / (60 * 60 * 1000);

const contains = ({ start, end }, instant) => {
  const value = instant.toISOString();
  return value >= start && value < end;
};

test("Chicago standard-time days run from 06:00Z to 06:00Z", () => {
  const { today } = leaderboardWindow(new Date("2026-01-15T18:00:00.000Z"));

  assert.deepEqual(today, {
    start: "2026-01-15T06:00:00.000Z",
    end: "2026-01-16T06:00:00.000Z",
  });
  assert.equal(hoursIn(today), 24);
});

test("Chicago daylight-time days run from 05:00Z to 05:00Z", () => {
  const { today } = leaderboardWindow(new Date("2026-07-15T18:00:00.000Z"));

  assert.deepEqual(today, {
    start: "2026-07-15T05:00:00.000Z",
    end: "2026-07-16T05:00:00.000Z",
  });
  assert.equal(hoursIn(today), 24);
});

test("Chicago spring-forward and fall-back days use their real 23- and 25-hour lengths", () => {
  const spring = leaderboardWindow(
    new Date("2026-03-08T18:00:00.000Z"),
  ).today;
  const fall = leaderboardWindow(
    new Date("2026-11-01T18:00:00.000Z"),
  ).today;

  assert.deepEqual(spring, {
    start: "2026-03-08T06:00:00.000Z",
    end: "2026-03-09T05:00:00.000Z",
  });
  assert.equal(hoursIn(spring), 23);

  assert.deepEqual(fall, {
    start: "2026-11-01T05:00:00.000Z",
    end: "2026-11-02T06:00:00.000Z",
  });
  assert.equal(hoursIn(fall), 25);
});

test("Chicago daily windows are half-open at the exact local-midnight boundary", () => {
  const justBefore = new Date("2026-07-15T04:59:59.999Z");
  const midnight = new Date("2026-07-15T05:00:00.000Z");
  const priorDay = leaderboardWindow(justBefore).today;
  const nextDay = leaderboardWindow(midnight).today;

  assert.equal(priorDay.end, nextDay.start);
  assert.equal(contains(priorDay, justBefore), true);
  assert.equal(contains(priorDay, midnight), false);
  assert.equal(contains(nextDay, midnight), true);
});

test("leaderboard and reset queries use the same inclusive-start, exclusive-end bounds", async () => {
  const source = await readFile(
    new URL("../lib/server/lunch-stars.ts", import.meta.url),
    "utf8",
  );
  const leaderboardSource = source.slice(
    source.indexOf("export async function getLeaderboard"),
    source.indexOf("export async function awardPoints"),
  );
  const resetSource = source.slice(
    source.indexOf("export async function resetToday"),
    source.indexOf("export async function getRecentActivity"),
  );

  assert.match(
    leaderboardSource,
    /pe\.created_at >= \? AND pe\.created_at < \?/,
  );
  assert.match(
    resetSource,
    /created_at >= \?[\s\S]*created_at < \?/,
  );
});
