import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";
import ts from "typescript";

const thresholds = { toddler: 10, kid: 20, teen: 30, adult: 40, swole: 50 };
const stages = ["baby", "toddler", "kid", "teen", "adult", "swole"];

function javascriptDataUrl(source) {
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
}

async function loadBearyAnimation() {
  const [thresholdSource, stageSource, animationSource] = await Promise.all([
    readFile(new URL("../app/beary-thresholds.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/beary-stages.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/beary-animation.ts", import.meta.url), "utf8"),
  ]);
  const thresholdUrl = javascriptDataUrl(thresholdSource);
  const linkedStageSource = stageSource.replaceAll(
    '"./beary-thresholds"',
    JSON.stringify(thresholdUrl),
  );
  const stageUrl = javascriptDataUrl(linkedStageSource);
  const linkedAnimationSource = animationSource
    .replaceAll('"./beary-thresholds"', JSON.stringify(thresholdUrl))
    .replaceAll('"./beary-stages"', JSON.stringify(stageUrl));
  const [stageModule, animationModule] = await Promise.all([
    import(stageUrl),
    import(javascriptDataUrl(linkedAnimationSource)),
  ]);
  return { ...stageModule, ...animationModule };
}

function sync(reduceBearyAnimation, state, total, targets = [], animate = true) {
  return reduceBearyAnimation(state, {
    type: "SYNC",
    total,
    thresholds,
    animate,
    targets,
  });
}

function finish(reduceBearyAnimation, state, type, phaseToken = state.phaseToken) {
  return reduceBearyAnimation(state, { type, phaseToken, thresholds });
}

test("the first live total snaps into place without replaying an old celebration", async () => {
  const { createBearyAnimationState, reduceBearyAnimation } = await loadBearyAnimation();
  const created = createBearyAnimationState(0, thresholds);

  assert.equal(created.initialized, false);
  assert.equal(created.phase, "uninitialized");

  const initialized = sync(
    reduceBearyAnimation,
    created,
    35,
    [{ id: 4, delta: 35 }],
  );
  assert.equal(initialized.initialized, true);
  assert.equal(initialized.phase, "idle");
  assert.equal(initialized.shownStage, "teen");
  assert.equal(initialized.completedTotal, 35);
  assert.equal(initialized.latestTotal, 35);
  assert.equal(initialized.feedCount, 0);
  assert.deepEqual(initialized.remainingStages, []);
  assert.deepEqual(initialized.activeTargets, []);
  assert.deepEqual(initialized.pendingTargets, []);

  assert.strictEqual(
    sync(reduceBearyAnimation, initialized, 35),
    initialized,
    "an unchanged polling result must not replay the animation",
  );
});

test("Beary keeps the old stage through feeding, then reveals and commits the next stage", async () => {
  const { createBearyAnimationState, reduceBearyAnimation } = await loadBearyAnimation();
  const baseline = sync(reduceBearyAnimation, createBearyAnimationState(9, thresholds), 9);
  const feeding = sync(reduceBearyAnimation, baseline, 10, [{ id: 2, delta: 1 }]);

  assert.equal(feeding.phase, "feeding");
  assert.equal(feeding.shownStage, "baby");
  assert.equal(feeding.incomingStage, null);
  assert.deepEqual(feeding.remainingStages, ["toddler"]);

  const fanfare = finish(reduceBearyAnimation, feeding, "FEED_FINISHED");
  assert.equal(fanfare.phase, "fanfare");
  assert.equal(fanfare.shownStage, "baby");
  assert.equal(fanfare.incomingStage, "toddler");
  assert.equal(fanfare.feedCount, 0);

  const settled = finish(reduceBearyAnimation, fanfare, "FANFARE_FINISHED");
  assert.equal(settled.phase, "idle");
  assert.equal(settled.shownStage, "toddler");
  assert.equal(settled.incomingStage, null);
  assert.equal(settled.completedTotal, 10);
  assert.equal(settled.announcement, "Beary grew into Toddler Beary.");
});

test("a large award celebrates every crossed stage in order", async () => {
  const { createBearyAnimationState, reduceBearyAnimation } = await loadBearyAnimation();
  const baseline = sync(reduceBearyAnimation, createBearyAnimationState(9, thresholds), 9);
  const feeding = sync(reduceBearyAnimation, baseline, 41, [{ id: 3, delta: 32 }]);

  assert.equal(feeding.feedCount, 12, "visual stars are capped without changing the score target");
  assert.equal(feeding.cycleTargetTotal, 41);
  assert.deepEqual(feeding.remainingStages, ["toddler", "kid", "teen", "adult"]);

  let state = finish(reduceBearyAnimation, feeding, "FEED_FINISHED");
  const arrivals = ["toddler", "kid", "teen", "adult"];
  for (const [index, stage] of arrivals.entries()) {
    assert.equal(state.phase, "fanfare");
    assert.equal(state.incomingStage, stage);
    const previousToken = state.phaseToken;
    state = finish(reduceBearyAnimation, state, "FANFARE_FINISHED");
    assert.ok(state.phaseToken > previousToken, `${stage} should get its own guarded phase`);
    assert.equal(state.shownStage, stage);
    if (index < arrivals.length - 1) {
      assert.equal(state.phase, "fanfare");
      assert.equal(state.incomingStage, arrivals[index + 1]);
    }
  }

  assert.equal(state.phase, "idle");
  assert.equal(state.completedTotal, 41);
  assert.equal(state.latestTotal, 41);
});

test("an award received mid-sequence waits for the frozen cycle and starts a second cycle", async () => {
  const { createBearyAnimationState, reduceBearyAnimation } = await loadBearyAnimation();
  const baseline = sync(reduceBearyAnimation, createBearyAnimationState(9, thresholds), 9);
  const firstCycle = sync(reduceBearyAnimation, baseline, 10, [{ id: 1, delta: 1 }]);
  const queued = sync(reduceBearyAnimation, firstCycle, 21, [{ id: 5, delta: 11 }]);

  assert.equal(queued.phase, "feeding");
  assert.equal(queued.cycleTargetTotal, 10);
  assert.equal(queued.latestTotal, 21);
  assert.deepEqual(queued.activeTargets, [{ id: 1, delta: 1 }]);
  assert.deepEqual(queued.pendingTargets, [{ id: 5, delta: 11 }]);

  const firstFanfare = finish(reduceBearyAnimation, queued, "FEED_FINISHED");
  const secondCycle = finish(reduceBearyAnimation, firstFanfare, "FANFARE_FINISHED");
  assert.equal(secondCycle.phase, "feeding");
  assert.equal(secondCycle.shownStage, "toddler");
  assert.equal(secondCycle.completedTotal, 10);
  assert.equal(secondCycle.cycleTargetTotal, 21);
  assert.equal(secondCycle.feedCount, 11);
  assert.deepEqual(secondCycle.remainingStages, ["kid"]);
  assert.deepEqual(secondCycle.activeTargets, [{ id: 5, delta: 11 }]);
  assert.deepEqual(secondCycle.pendingTargets, []);
  assert.equal(
    secondCycle.announcement,
    "Beary grew into Toddler Beary.",
    "starting the queued cycle must not erase the completed stage announcement",
  );
});

test("stale completions are ignored and a decrease cancels pending animation state", async () => {
  const { createBearyAnimationState, reduceBearyAnimation } = await loadBearyAnimation();
  const baseline = sync(reduceBearyAnimation, createBearyAnimationState(19, thresholds), 19);
  const feeding = sync(reduceBearyAnimation, baseline, 31, [{ id: 6, delta: 12 }]);

  assert.strictEqual(
    finish(reduceBearyAnimation, feeding, "FEED_FINISHED", feeding.phaseToken - 1),
    feeding,
    "a completion from an obsolete CSS animation or fallback timer must be inert",
  );

  const reset = sync(reduceBearyAnimation, feeding, 0);
  assert.equal(reset.phase, "idle");
  assert.equal(reset.shownStage, "baby");
  assert.equal(reset.completedTotal, 0);
  assert.equal(reset.latestTotal, 0);
  assert.equal(reset.feedCount, 0);
  assert.deepEqual(reset.remainingStages, []);
  assert.deepEqual(reset.activeTargets, []);
  assert.deepEqual(reset.pendingTargets, []);
  assert.ok(reset.phaseToken > feeding.phaseToken);

  const motionOffSnap = reduceBearyAnimation(reset, {
    type: "SNAP",
    total: 25,
    thresholds,
  });
  assert.equal(motionOffSnap.phase, "idle");
  assert.equal(motionOffSnap.shownStage, "kid");
  assert.equal(motionOffSnap.completedTotal, 25);
});

test("entering Swole gets an arrival fanfare while later Swole awards get the action sequence", async () => {
  const { createBearyAnimationState, reduceBearyAnimation } = await loadBearyAnimation();
  const baseline = sync(reduceBearyAnimation, createBearyAnimationState(49, thresholds), 49);
  const feeding = sync(reduceBearyAnimation, baseline, 50, [{ id: 2, delta: 1 }]);

  assert.equal(feeding.phase, "feeding");
  assert.equal(feeding.shownStage, "adult");
  assert.deepEqual(feeding.remainingStages, ["swole"]);

  const arrival = finish(reduceBearyAnimation, feeding, "FEED_FINISHED");
  assert.equal(arrival.phase, "fanfare");
  assert.equal(arrival.shownStage, "adult");
  assert.equal(arrival.incomingStage, "swole");

  const swole = finish(reduceBearyAnimation, arrival, "FANFARE_FINISHED");
  assert.equal(swole.phase, "idle");
  assert.equal(swole.shownStage, "swole");

  const action = sync(reduceBearyAnimation, swole, 52, [{ id: 4, delta: 2 }]);
  assert.equal(action.phase, "swole-action");
  assert.equal(action.shownStage, "swole");
  assert.equal(action.incomingStage, null);
  assert.deepEqual(action.remainingStages, []);
  assert.deepEqual(action.activeTargets, [{ id: 4, delta: 2 }]);

  const settled = finish(reduceBearyAnimation, action, "SWOLE_ACTION_FINISHED");
  assert.equal(settled.phase, "idle");
  assert.equal(settled.completedTotal, 52);

  const initialSwole = sync(
    reduceBearyAnimation,
    createBearyAnimationState(0, thresholds),
    75,
  );
  assert.equal(initialSwole.phase, "idle");
  assert.equal(initialSwole.shownStage, "swole");
  assert.equal(initialSwole.incomingStage, null);
});

test("stage visuals grow monotonically after normalizing each artwork's visible alpha bounds", async () => {
  const { BEARY_STAGE_ORDER, BEARY_STAGE_VISUALS } = await loadBearyAnimation();
  const containerAspect = 1200 / 1310;
  const normalizedRanges = [];

  for (const stage of BEARY_STAGE_ORDER) {
    const contents = await readFile(
      new URL(`../public/beary-${stage}-closed.png`, import.meta.url),
    );
    const image = await sharp(contents)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let minY = image.info.height;
    let maxY = -1;
    for (let y = 0; y < image.info.height; y += 1) {
      for (let x = 0; x < image.info.width; x += 1) {
        if (image.data[(y * image.info.width + x) * 4 + 3] > 8) {
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    assert.ok(maxY >= minY, `${stage} should contain visible mascot pixels`);

    const visual = BEARY_STAGE_VISUALS[stage];
    const visibleAlphaRatio = (maxY - minY + 1) / image.info.height;
    const imageAspect = image.info.width / image.info.height;
    const objectFitHeightRatio = Math.min(1, containerAspect / imageAspect);
    const artworkCorrection = visibleAlphaRatio * objectFitHeightRatio * visual.frameScale;
    const start = visual.growthStart * artworkCorrection;
    const end = visual.growthEnd * artworkCorrection;

    assert.ok(Number.isFinite(start) && Number.isFinite(end));
    assert.ok(start <= end, `${stage} must not shrink while earning stars`);
    normalizedRanges.push({ stage, start, end });
  }

  assert.deepEqual(BEARY_STAGE_ORDER, stages);
  for (let index = 1; index < normalizedRanges.length; index += 1) {
    const previous = normalizedRanges[index - 1];
    const current = normalizedRanges[index];
    assert.ok(
      current.start > previous.end,
      `${current.stage} should begin visibly larger than ${previous.stage} ends`,
    );
  }
});

test("every stage has an in-bounds mouth target that rises with Beary's visible size", async () => {
  const {
    BEARY_STAGE_ORDER,
    BEARY_STAGE_VISUALS,
    SWOLE_CATCH_POSE,
  } = await loadBearyAnimation();
  let previousMouthHeight = -Infinity;

  for (const stage of BEARY_STAGE_ORDER) {
    const visual = BEARY_STAGE_VISUALS[stage];
    for (const growth of [visual.growthStart, visual.growthEnd]) {
      const mouthX = visual.mouthOffsetX * growth;
      const mouthY = 280 - visual.mouthDistanceFromBottom * growth;
      assert.ok(Number.isFinite(mouthX) && Number.isFinite(mouthY), `${stage} mouth target`);
      assert.ok(Math.abs(mouthX) < 80, `${stage} mouth should stay near the mascot center`);
      assert.ok(mouthY >= 0 && mouthY <= 280, `${stage} mouth should stay inside the stage`);
    }
    const mouthHeight = visual.mouthDistanceFromBottom * visual.growthStart;
    assert.ok(mouthHeight > previousMouthHeight, `${stage} mouth should rise with the stage`);
    previousMouthHeight = mouthHeight;
  }

  assert.deepEqual(
    Object.fromEntries(
      BEARY_STAGE_ORDER.map((stage) => [stage, BEARY_STAGE_VISUALS[stage].sceneOffsetX]),
    ),
    { baby: 0, toddler: 0, kid: 0, teen: 0, adult: 0, swole: -24 },
    "only Swole needs the measured leftward scene correction",
  );
  assert.deepEqual(SWOLE_CATCH_POSE, { mouthOffsetX: -12, mouthOffsetY: -79 });
});

test("Swole throws caught stars toward their awarded classroom columns", async () => {
  const [board, bearcat] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupStarBearcat.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(board, /data-classroom-id=\{classroom\.id\}/);
  assert.match(
    board,
    /className="leaderboard-lane__class">[\s\S]{0,180}className=\{`mascot-sticker[^`]*`\} data-star-target/,
  );
  assert.doesNotMatch(board, /className="leaderboard-lane__class" data-star-target/);
  assert.match(bearcat, /presentation\.activeTargets\.flatMap/);
  assert.match(bearcat, /"--bearcat-figure-x": `\$\{visual\.sceneOffsetX\}px`/);
  assert.match(bearcat, /"--bearcat-scene-x": `\$\{shownVisual\.sceneOffsetX\}px`/);
  assert.match(
    bearcat,
    /const catchX = stageRect\.left \+ stageRect\.width \/ 2 \+ shownVisual\.sceneOffsetX \+ mouthX \+ SWOLE_CATCH_POSE\.mouthOffsetX/,
  );
  assert.match(
    bearcat,
    /const catchY = stageRect\.top \+ mouthY \+ SWOLE_CATCH_POSE\.mouthOffsetY/,
  );
  assert.match(
    bearcat,
    /`\[data-classroom-id="\$\{classroomId\}"\] \[data-star-target\]`/,
  );
  assert.match(bearcat, /targetNode\?\.getBoundingClientRect\(\)/);
  assert.match(bearcat, /targetX:\s*targetRect \? targetRect\.left \+ targetRect\.width \/ 2 : fallbackX/);
  assert.match(bearcat, /arcY:[\s\S]*targetRect\.top \+ targetRect\.height \/ 2/);
  assert.match(bearcat, /targetY:\s*targetRect \? targetRect\.top \+ targetRect\.height \/ 2 : fallbackY/);
  for (const variable of [
    "start-x",
    "start-y",
    "catch-x",
    "catch-y",
    "arc-x",
    "arc-y",
    "target-x",
    "target-y",
  ]) {
    assert.match(bearcat, new RegExp(`--swole-${variable}`));
  }
});

test("fanfare, Swole arrival and Swole action have guarded CSS motion and a motion-off fallback", async () => {
  const [board, bearcat, styles, beary] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupStarBearcat.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    loadBearyAnimation(),
  ]);

  assert.match(bearcat, /data-beary-stage=\{shownStage\}/);
  assert.match(bearcat, /data-beary-phase=\{presentation\.phase\}/);
  assert.match(bearcat, /data-beary-token=\{presentation\.phaseToken\}/);
  assert.match(bearcat, /data-beary-incoming-stage=\{incomingStage \?\? undefined\}/);
  assert.match(bearcat, /presentation\.phase === "fanfare" \? "is-fanfare"/);
  assert.match(bearcat, /isSwoleArrival \? "is-swole-arrival"/);
  assert.match(bearcat, /isSwoleAction \? "is-swole-action"/);
  assert.match(bearcat, /event\.animationName === "bearcatNibble"/);
  assert.match(bearcat, /event\.animationName === "bearyStageArrive" \|\| event\.animationName === "swolePowerUp"/);
  assert.match(bearcat, /event\.animationName === "swoleJumpCatchThrow"/);

  assert.match(styles, /\.group-star-bearcat\.is-fanfare \.group-star-bearcat__figure--incoming \.group-star-bearcat__art\s*\{[\s\S]*animation:\s*bearyStageArrive/);
  assert.match(styles, /\.group-star-bearcat\.is-swole-arrival \.group-star-bearcat__figure--incoming \.group-star-bearcat__art\s*\{[\s\S]*animation:\s*swolePowerUp/);
  assert.match(styles, /\.group-star-bearcat\.is-swole-action \.group-star-bearcat__figure--shown \.group-star-bearcat__art\s*\{[\s\S]*animation:\s*swoleJumpCatchThrow/);
  assert.match(styles, /\.swole-star-flight i\s*\{[\s\S]*animation:\s*swoleStarCatchThrow/);
  assert.match(styles, /@keyframes swoleStarCatchThrow\s*\{[\s\S]*var\(--swole-catch-x\)[\s\S]*var\(--swole-arc-x\)[\s\S]*var\(--swole-target-x\)/);
  assert.match(
    styles,
    /\.group-star-bearcat__figure\s*\{[^}]*left:\s*calc\(50% \+ var\(--bearcat-figure-x, 0px\)\)[^}]*width:\s*190px/,
  );
  assert.match(styles, /:fullscreen \.group-star-bearcat__figure\s*\{\s*width:\s*190px/);
  assert.doesNotMatch(styles, /\.group-star-bearcat__figure\s*\{[^}]*width:\s*(?:min|clamp)\(/);
  assert.match(
    styles,
    /\.group-star-bearcat__drops i\s*\{[\s\S]*left:\s*calc\(50% \+ var\(--bearcat-scene-x, 0px\)\)/,
  );
  const feedAnimation = styles.match(/@keyframes bearcatStarFeed\s*\{([\s\S]*?)\n\}/);
  const flightAnimation = styles.match(/@keyframes swoleStarCatchThrow\s*\{([\s\S]*?)\n\}/);
  assert.ok(feedAnimation && flightAnimation);
  assert.match(feedAnimation[1], /translateX\(calc\(-50% \+ var\(--bearcat-drop-x\)\)\)/);
  assert.match(feedAnimation[1], /translateX\(calc\(-50% \+ var\(--bearcat-mouth-x\)\)\)/);
  assert.ok(
    (flightAnimation[1].match(/translate\(-50%, -50%\)/g) ?? []).length >= 6,
    "every Swole flight waypoint should use the glyph center as its measured coordinate",
  );

  const mascotAction = styles.match(
    /\.group-star-bearcat\.is-swole-action \.group-star-bearcat__figure--shown \.group-star-bearcat__art\s*\{([\s\S]*?)\}/,
  );
  const starFlight = styles.match(/\.swole-star-flight i\s*\{([\s\S]*?)\}/);
  const flightCap = bearcat.match(/\.slice\(0, (\d+)\)/);
  const flightStagger = bearcat.match(/delay:\s*index \* (\d+)/);
  assert.ok(mascotAction && starFlight && flightCap && flightStagger);
  const mascotDuration = mascotAction[1].match(
    /animation:\s*swoleJumpCatchThrow\s+([\d.]+)(ms|s)/,
  );
  const flightDuration = starFlight[1].match(
    /animation:\s*swoleStarCatchThrow\s+([\d.]+)(ms|s)/,
  );
  assert.ok(mascotDuration && flightDuration);
  const toMilliseconds = (value, unit) => Number(value) * (unit === "s" ? 1000 : 1);
  const latestFlightEnd =
    toMilliseconds(flightDuration[1], flightDuration[2]) +
    (Number(flightCap[1]) - 1) * Number(flightStagger[1]);
  assert.ok(
    toMilliseconds(mascotDuration[1], mascotDuration[2]) >= latestFlightEnd,
    "the primary mascot animation must not finish before the last thrown star reaches its column",
  );
  assert.ok(
    beary.BEARY_SEQUENCE_TIMING.swoleActionMs >= latestFlightEnd,
    "the Swole fallback timer must leave enough time for the last thrown star",
  );
  assert.match(
    styles,
    /\.board-shell\.motion-off \.group-star-bearcat__drops,[\s\S]*\.board-shell\.motion-off \.beary-stage-fanfare,[\s\S]*\.board-shell\.motion-off \.swole-power-aura,[\s\S]*\.board-shell\.motion-off \.swole-star-flight\s*\{\s*display:\s*none !important/,
  );
  assert.match(
    styles,
    /\.board-shell\.motion-off \.group-star-bearcat__figure,[\s\S]*\.board-shell\.motion-off \.group-star-bearcat__art\s*\{[\s\S]*animation:\s*none !important;[\s\S]*transition:\s*none !important/,
  );
  assert.match(board, /if \(motionEnabled\) return;[\s\S]*type: "SNAP"/);
  assert.match(
    board,
    /const hadScoreBaseline = previousMetrics\.current\.size > 0[\s\S]*animate:\s*hadScoreBaseline\s*&&\s*motionEnabledRef\.current/,
  );
  assert.match(board, /document\.visibilityState === "visible"/);
  assert.match(
    board,
    /const refreshVisibleBoard = \(\) => \{[\s\S]*document\.visibilityState === "visible"[\s\S]*type: "SNAP"/,
  );
  assert.match(board, /const timer = window\.setTimeout\([\s\S]*phaseToken[\s\S]*return \(\) => window\.clearTimeout\(timer\)/);
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.board-shell\.motion-on \.group-star-bearcat\.is-fanfare \.group-star-bearcat__figure--incoming[\s\S]*animation:\s*bearyStageArrive[^;]*!important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.board-shell\.motion-on \.group-star-bearcat\.is-swole-action \.group-star-bearcat__figure--shown \.group-star-bearcat__art[\s\S]*animation:\s*swoleJumpCatchThrow[^;]*!important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.board-shell\.motion-on \.swole-star-flight i[\s\S]*animation:\s*swoleStarCatchThrow[^;]*!important/,
  );
});
