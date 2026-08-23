import assert from "node:assert/strict";
import test from "node:test";

import {
  LUNCH_CEREMONY_QUESTION_MS,
  LUNCH_CEREMONY_WINNERS_MS,
  lunchCeremonyEffectiveRevealAt,
  lunchCeremonyQuestionDelay,
} from "../app/lunch-end-timing.ts";

test("the lunch finale reveals winners promptly, including for an older long countdown", () => {
  assert.equal(LUNCH_CEREMONY_QUESTION_MS, 3_000);
  assert.equal(LUNCH_CEREMONY_WINNERS_MS, 15_000);
  assert.equal(lunchCeremonyQuestionDelay(60_000, 0), 3_000);
  assert.equal(lunchCeremonyEffectiveRevealAt(0, 60_000), 3_000);
  assert.equal(lunchCeremonyEffectiveRevealAt(10_000, 70_000), 13_000);
  assert.equal(lunchCeremonyQuestionDelay(3_000, 0), 3_000);
  assert.equal(lunchCeremonyQuestionDelay(1_000, 2_000), 0);
});
