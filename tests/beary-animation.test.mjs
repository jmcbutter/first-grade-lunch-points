import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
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

async function loadSwolePoses() {
  const source = await readFile(
    new URL("../app/swole-poses.ts", import.meta.url),
    "utf8",
  );
  return import(javascriptDataUrl(source));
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

function getKeyframeStep(keyframes, percent) {
  const expectedLabel = `${percent}%`;
  for (const match of keyframes.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const labels = match[1].split(",").map((label) => label.trim());
    if (labels.includes(expectedLabel)) return match[2];
  }
  assert.fail(`expected a ${expectedLabel} keyframe`);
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
  const { BEARY_STAGE_ORDER, BEARY_STAGE_VISUALS } = await loadBearyAnimation();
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
    { baby: 0, toddler: 0, kid: 0, teen: 0, adult: 0, swole: 0 },
    "every Beary stage should share the centered scene registration",
  );
});

test("Swole pose timelines follow the requested transformation and star-award stories", async () => {
  const [{
    SWOLE_POSE_ASSETS,
    SWOLE_POSE_SCENE_MS,
    SWOLE_POSE_TIMELINES,
  }, { BEARY_SEQUENCE_TIMING }, styles] = await Promise.all([
    loadSwolePoses(),
    loadBearyAnimation(),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  const runtimePoses = [
    "closed",
    "open",
    "power-up",
    "gulp",
    "windup",
    "punch",
    "throw",
    "victory",
  ];
  const generatedPoses = ["power-up", "gulp", "windup", "punch", "throw", "victory"];

  assert.deepEqual(
    Object.fromEntries(
      runtimePoses.map((pose) => [pose, SWOLE_POSE_ASSETS[pose]]),
    ),
    {
      closed: {
        src: "/beary-swole-sprite-closed.webp",
        width: 1536,
        height: 1536,
        visualScale: 1,
      },
      open: {
        src: "/beary-swole-sprite-open.webp",
        width: 1536,
        height: 1536,
        visualScale: 1,
      },
      "power-up": {
        src: "/beary-swole-sprite-power-up.webp",
        width: 1536,
        height: 1536,
        visualScale: 1.1,
      },
      gulp: {
        src: "/beary-swole-sprite-gulp.webp",
        width: 1536,
        height: 1536,
        visualScale: 1.1,
      },
      windup: {
        src: "/beary-swole-sprite-windup.webp",
        width: 1536,
        height: 1536,
        visualScale: 1.1,
      },
      punch: {
        src: "/beary-swole-sprite-punch.webp",
        width: 1536,
        height: 1536,
        visualScale: 1.1,
      },
      throw: {
        src: "/beary-swole-sprite-throw.webp",
        width: 1536,
        height: 1536,
        visualScale: 1.1,
      },
      victory: {
        src: "/beary-swole-sprite-victory.webp",
        width: 1536,
        height: 1536,
        visualScale: 1.1,
      },
    },
    "the eight-frame runtime manifest should preserve normalized sizes and pose registration",
  );
  assert.deepEqual(Object.keys(SWOLE_POSE_ASSETS), runtimePoses);
  assert.deepEqual(SWOLE_POSE_TIMELINES.arrival, [
    { pose: "power-up", startPercent: 0, endPercent: 45 },
    { pose: "windup", startPercent: 45, endPercent: 88 },
    { pose: "closed", startPercent: 88, endPercent: 100 },
  ]);
  assert.deepEqual(SWOLE_POSE_TIMELINES.action, [
    { pose: "punch", startPercent: 0, endPercent: 20 },
    { pose: "victory", startPercent: 20, endPercent: 33.1 },
    { pose: "gulp", startPercent: 33.1, endPercent: 45 },
    { pose: "power-up", startPercent: 45, endPercent: 58 },
    { pose: "throw", startPercent: 58, endPercent: 81 },
    { pose: "victory", startPercent: 81, endPercent: 94 },
    { pose: "closed", startPercent: 94, endPercent: 100 },
  ]);
  assert.deepEqual(
    SWOLE_POSE_SCENE_MS,
    { arrival: 3100, action: 3800 },
    "changing the pose order should not lengthen either full-screen scene",
  );

  const arrivalDuration = styles.match(
    /\.swole-screen-scene__figure--arrival\s*\{[^}]*animation:\s*swoleScreenPowerUp\s+([\d.]+)s/,
  );
  const actionDuration = styles.match(
    /\.swole-screen-scene__figure--action\s*\{[^}]*animation:\s*swoleScreenRoam\s+([\d.]+)s/,
  );
  assert.ok(arrivalDuration && actionDuration);
  assert.equal(SWOLE_POSE_SCENE_MS.arrival, Number(arrivalDuration[1]) * 1000);
  assert.equal(SWOLE_POSE_SCENE_MS.action, Number(actionDuration[1]) * 1000);
  assert.ok(BEARY_SEQUENCE_TIMING.swoleArrivalMs >= SWOLE_POSE_SCENE_MS.arrival);
  assert.ok(BEARY_SEQUENCE_TIMING.swoleActionMs >= SWOLE_POSE_SCENE_MS.action);

  for (const [mode, timeline] of Object.entries(SWOLE_POSE_TIMELINES)) {
    assert.ok(timeline.length > 0, `${mode} should have at least one pose`);
    assert.equal(timeline[0].startPercent, 0, `${mode} should begin at zero`);
    assert.equal(timeline.at(-1).endPercent, 100, `${mode} should fill the scene`);
    for (const [index, window] of timeline.entries()) {
      assert.ok(SWOLE_POSE_ASSETS[window.pose], `${mode} should use a known ${window.pose} pose`);
      assert.ok(window.startPercent >= 0 && window.startPercent < 100);
      assert.ok(window.endPercent > 0 && window.endPercent <= 100);
      assert.ok(window.startPercent < window.endPercent, `${window.pose} needs visible time`);
      if (index > 0) {
        assert.equal(
          window.startPercent,
          timeline[index - 1].endPercent,
          `${mode} should not flash blank or overlap between poses`,
        );
      }
    }
  }

  const publicSpriteFiles = (await readdir(new URL("../public/", import.meta.url)))
    .filter((filename) => /^beary-swole-sprite-[a-z-]+\.webp$/.test(filename))
    .sort();
  const manifestSpriteFiles = Object.values(SWOLE_POSE_ASSETS)
    .map(({ src }) => src.slice(1))
    .sort();
  assert.deepEqual(
    manifestSpriteFiles,
    publicSpriteFiles,
    "every production Swole sprite should be declared in the runtime manifest",
  );

  const referencedPoses = new Set(
    Object.values(SWOLE_POSE_TIMELINES).flatMap((timeline) =>
      timeline.map(({ pose }) => pose),
    ),
  );
  for (const pose of generatedPoses) {
    assert.ok(referencedPoses.has(pose), `${pose} should appear in an on-screen timeline`);
  }
  assert.ok(referencedPoses.has("closed"), "the transformation should finish on the settled pose");
  assert.equal(
    referencedPoses.has("open"),
    false,
    "the unused open-mouth frame should stay available and preloaded without interrupting either story",
  );

  const arrivalPoses = SWOLE_POSE_TIMELINES.arrival.map(({ pose }) => pose);
  const actionPoses = SWOLE_POSE_TIMELINES.action.map(({ pose }) => pose);
  assert.deepEqual(
    arrivalPoses,
    ["power-up", "windup", "closed"],
    "the transformation should power up, wind up, then settle",
  );
  assert.deepEqual(
    actionPoses,
    ["punch", "victory", "gulp", "power-up", "throw", "victory", "closed"],
    "a star award should gear up, jump, gulp, power up, throw, celebrate, then settle",
  );

  const starCatchMs = 3700 * 0.34;
  const gulpWindow = SWOLE_POSE_TIMELINES.action.find(({ pose }) => pose === "gulp");
  assert.ok(gulpWindow, "the star catch needs the gulp pose");
  assert.ok(
    starCatchMs >= SWOLE_POSE_SCENE_MS.action * gulpWindow.startPercent / 100
      && starCatchMs <= SWOLE_POSE_SCENE_MS.action * gulpWindow.endPercent / 100,
    "the gulp artwork should own the shared 1,258 ms catch instant",
  );

  const punchWindow = SWOLE_POSE_TIMELINES.action.find(({ pose }) => pose === "punch");
  const powerUpWindow = SWOLE_POSE_TIMELINES.action.find(({ pose }) => pose === "power-up");
  const throwWindow = SWOLE_POSE_TIMELINES.action.find(({ pose }) => pose === "throw");
  const victoryWindows = SWOLE_POSE_TIMELINES.action.filter(({ pose }) => pose === "victory");
  assert.ok(punchWindow && powerUpWindow && throwWindow);
  assert.equal(victoryWindows.length, 2, "the action should celebrate both before and after the throw");
  assert.equal(powerUpWindow.endPercent, throwWindow.startPercent);
  assert.equal(
    throwWindow.startPercent,
    58,
    "the throw artwork should take over when Beary reaches the throw waypoint",
  );

  const roamingKeyframes = styles.match(/@keyframes swoleScreenRoam\s*\{([\s\S]*?)\n\}/)?.[1];
  const starFlightKeyframes = styles.match(/@keyframes swoleStarCatchThrow\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(roamingKeyframes && starFlightKeyframes);

  for (const percent of [0, 10, 17, 20]) {
    const step = getKeyframeStep(roamingKeyframes, percent);
    assert.match(step, /var\(--swole-home-x\)/);
    assert.match(step, /var\(--swole-home-y\)/);
  }

  const jumpApex = getKeyframeStep(roamingKeyframes, 27);
  assert.match(jumpApex, /var\(--swole-catch-anchor-x\)/);
  assert.match(jumpApex, /var\(--swole-catch-anchor-y\)/);
  const jumpCatch = getKeyframeStep(roamingKeyframes, 33.1);
  const gulpHold = getKeyframeStep(roamingKeyframes, 39);
  const gulpEnd = getKeyframeStep(roamingKeyframes, 45);
  const powerUpRise = getKeyframeStep(roamingKeyframes, 50);
  const powerUpPeak = getKeyframeStep(roamingKeyframes, 54);
  const powerUpEnd = getKeyframeStep(roamingKeyframes, 58);
  for (const step of [jumpCatch, gulpHold, gulpEnd, powerUpRise, powerUpPeak, powerUpEnd]) {
    assert.match(step, /var\(--swole-catch-anchor-x\)/);
    assert.match(step, /var\(--swole-catch-anchor-y\)/);
  }

  const throwRelease = getKeyframeStep(roamingKeyframes, 66.2);
  assert.match(throwRelease, /var\(--swole-throw-x\)/);
  assert.match(throwRelease, /var\(--swole-throw-y\)/);

  const starCatch = getKeyframeStep(starFlightKeyframes, 34);
  assert.match(starCatch, /var\(--swole-catch-x\)/);
  assert.match(starCatch, /var\(--swole-catch-y\)/);
  const starHeld = getKeyframeStep(starFlightKeyframes, 42);
  assert.match(starHeld, /var\(--swole-catch-x\)/);
  assert.match(starHeld, /var\(--swole-catch-y\)/);
  const swallowedStar = getKeyframeStep(starFlightKeyframes, 46);
  assert.match(swallowedStar, /opacity:\s*0/);
  const hiddenRelease = getKeyframeStep(starFlightKeyframes, 67.9);
  assert.match(hiddenRelease, /opacity:\s*0/);
  const starRelease = getKeyframeStep(starFlightKeyframes, 68);
  assert.match(starRelease, /opacity:\s*1/);
  assert.match(starRelease, /var\(--swole-arc-x\)/);
  assert.match(starRelease, /var\(--swole-arc-y\)/);

  const figureReleaseMs = SWOLE_POSE_SCENE_MS.action * 0.662;
  const starReleaseMs = 3700 * 0.68;
  assert.ok(
    Math.abs(figureReleaseMs - starReleaseMs) <= 1,
    "Beary should reach the throw anchor when the swallowed stars reappear on their release arc",
  );

  const targetArrival = getKeyframeStep(starFlightKeyframes, 92);
  assert.match(targetArrival, /var\(--swole-target-x\)/);
  assert.match(targetArrival, /var\(--swole-target-y\)/);
  const flightEnd = getKeyframeStep(starFlightKeyframes, 100);
  assert.match(flightEnd, /opacity:\s*0/);

  for (const percent of [81, 88]) {
    const victoryReturn = getKeyframeStep(roamingKeyframes, percent);
    assert.match(victoryReturn, /var\(--swole-catch-anchor-x\)/);
    assert.match(victoryReturn, /var\(--swole-catch-anchor-y\)/);
  }
  for (const percent of [94, 100]) {
    const homecoming = getKeyframeStep(roamingKeyframes, percent);
    assert.match(homecoming, /var\(--swole-home-x\)/);
    assert.match(homecoming, /var\(--swole-home-y\)/);
  }
});

test("Swole pose layers stay decorative and cannot finish the outer roam early", async () => {
  const [bearcat, styles] = await Promise.all([
    readFile(new URL("../app/GroupStarBearcat.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(bearcat, /from "\.\/swole-poses"/);
  assert.match(bearcat, /const poseWindows = SWOLE_POSE_TIMELINES\[mode\]/);
  assert.match(bearcat, /poseWindows\.map\(\(\{ pose, startPercent, endPercent \}, index\) =>/);
  assert.match(bearcat, /const asset = SWOLE_POSE_ASSETS\[pose\]/);
  assert.match(bearcat, /data-swole-pose=\{pose\}/);
  assert.match(bearcat, /src=\{asset\.src\}/);
  assert.match(bearcat, /width=\{asset\.width\}/);
  assert.match(bearcat, /height=\{asset\.height\}/);
  assert.match(bearcat, /"--swole-pose-scale": asset\.visualScale/);
  assert.match(
    styles,
    /\.swole-screen-scene__pose\s*\{[^}]*scale:\s*var\(--swole-pose-scale, 1\)/,
    "each normalized frame should apply its manifest registration scale",
  );
  assert.match(
    bearcat,
    /data-swole-pose=\{pose\}[\s\S]{0,650}alt=""[\s\S]{0,120}aria-hidden="true"/,
    "each generated pose should be silent decorative artwork",
  );
  assert.match(
    bearcat,
    /className=\{`swole-screen-scene[\s\S]{0,350}aria-hidden="true"/,
    "the full-screen scene should remain outside the accessibility tree",
  );

  assert.match(bearcat, /const spritePreloads = useRef<HTMLImageElement\[]>\(\[\]\)/);
  assert.match(
    bearcat,
    /useEffect\(\(\) => \{[\s\S]*spritePreloads\.current = Object\.values\(SWOLE_POSE_ASSETS\)\s*\.map\(\(\{ src \}\) => \{[\s\S]*new window\.Image\(\)[\s\S]*sprite\.src = src[\s\S]*return sprite[\s\S]*\}\);[\s\S]*\}, \[\]\);/,
    "all eight manifest frames should preload once when the scoreboard mounts",
  );

  assert.match(bearcat, /if \(event\.target !== event\.currentTarget\) return;/);
  assert.match(
    bearcat,
    /event\.animationName === "swoleScreenRoam"[\s\S]{0,100}onSwoleActionAnimationEnd/,
    "only the outer roaming animation should commit the Swole action",
  );
  assert.doesNotMatch(
    bearcat,
    /event\.animationName === "swolePoseWindow"/,
    "a child pose window must never advance the reducer",
  );

  assert.match(
    styles,
    /\.swole-screen-scene__pose\s*\{[^}]*opacity:\s*0;[^}]*animation:\s*swolePoseWindow\s+var\(--swole-pose-duration\)\s+var\(--swole-pose-delay\)\s+steps\(1, end\)/,
  );
  assert.match(styles, /@keyframes swolePoseWindow\s*\{[\s\S]*opacity:\s*1/);
  assert.match(
    bearcat,
    /const showSwoleScreen = motionEnabled && \(isSwoleArrival \|\| isSwoleAction\)/,
  );
  assert.match(
    styles,
    /\.swole-screen-scene\.motion-off\s*\{\s*display:\s*none !important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.swole-screen-scene\.motion-on \.swole-screen-scene__pose[\s\S]*animation:\s*swolePoseWindow[^;]*!important/,
    "the projector's explicit Celebrations On setting should keep pose changes enabled",
  );
});

test("Swole uses viewport geometry to catch stars and throw them toward awarded classrooms", async () => {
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
  assert.match(bearcat, /import \{ createPortal \} from "react-dom"/);
  assert.match(bearcat, /const showSwoleScreen = motionEnabled && \(isSwoleArrival \|\| isSwoleAction\)/);
  assert.match(bearcat, /const viewportWidth = document\.documentElement\.clientWidth/);
  assert.match(bearcat, /const viewportHeight = document\.documentElement\.clientHeight/);
  assert.match(
    bearcat,
    /const screenScale = clamp\([\s\S]*Math\.min\(viewportWidth \/ 400, viewportHeight \/ 230\)[\s\S]*1\.75,[\s\S]*3\.4/,
  );
  assert.match(bearcat, /const catchMouthX = viewportWidth \* 0\.5/);
  assert.match(bearcat, /const catchMouthY = viewportHeight \* \(viewportWidth < 600 \? 0\.28 : 0\.25\)/);
  assert.match(
    bearcat,
    /const catchAnchorX = catchMouthX - swoleVisual\.mouthOffsetX \* screenScale/,
  );
  assert.match(
    bearcat,
    /const catchAnchorY = catchMouthY \+ swoleVisual\.mouthDistanceFromBottom \* screenScale/,
  );
  assert.match(bearcat, /presentation\.activeTargets\.flatMap/);
  assert.match(
    bearcat,
    /`\[data-classroom-id="\$\{classroomId\}"\] \[data-star-target\]`/,
  );
  assert.match(bearcat, /targetNode\?\.getBoundingClientRect\(\)/);
  assert.match(bearcat, /const targetX = clamp\([\s\S]*targetRect\.left \+ targetRect\.width \/ 2[\s\S]*viewportWidth - 34/);
  assert.match(bearcat, /const targetY = clamp\([\s\S]*targetRect\.top \+ targetRect\.height \/ 2[\s\S]*viewportHeight - 34/);
  assert.match(bearcat, /sweepLeftX: viewportWidth \* 0\.12/);
  assert.match(bearcat, /sweepRightX: viewportWidth \* 0\.88/);
  assert.match(bearcat, /throwX: clamp\(targetCenterX, viewportWidth \* 0\.18, viewportWidth \* 0\.82\)/);
  assert.match(
    bearcat,
    /createPortal\([\s\S]*className=\{`swole-screen-scene[\s\S]*data-swole-screen-mode=[\s\S]*aria-hidden="true"[\s\S]*document\.body/,
  );
  assert.match(
    bearcat,
    /presentation\.phase === "fanfare" && incomingStage && !isSwoleArrival/,
    "the sidebar must not render a duplicate incoming Swole figure behind the portal",
  );
  for (const variable of [
    "home-x",
    "home-y",
    "home-scale",
    "catch-anchor-x",
    "catch-anchor-y",
    "screen-scale",
    "sweep-left-x",
    "sweep-left-y",
    "sweep-right-x",
    "sweep-right-y",
    "throw-x",
    "throw-y",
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

test("the Swole power-up and roaming action use a guarded full-screen portal", async () => {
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
  assert.match(bearcat, /event\.animationName === "bearyStageArrive" \|\| event\.animationName === "swoleScreenPowerUp"/);
  assert.match(bearcat, /event\.animationName === "swoleScreenRoam"/);

  assert.match(styles, /\.group-star-bearcat\.is-fanfare \.group-star-bearcat__figure--incoming \.group-star-bearcat__art\s*\{[\s\S]*animation:\s*bearyStageArrive/);
  assert.match(
    bearcat,
    /className=\{`swole-screen-scene swole-screen-scene--\$\{isSwoleArrival \? "arrival" : "action"\}/,
  );
  assert.match(bearcat, /data-swole-screen-mode=\{isSwoleArrival \? "arrival" : "action"\}/);
  for (const child of ["backdrop", "rays", "shockwaves", "bolts"]) {
    assert.match(bearcat, new RegExp(`swole-screen-scene__${child}`));
  }
  assert.doesNotMatch(
    bearcat,
    /swole-screen-scene__title|Swole Beary unlocked!/i,
    "Swole's arrival should stay purely visual without an unlock label",
  );
  assert.match(bearcat, /className=\{`swole-screen-scene__figure swole-screen-scene__figure--\$\{mode\}`\}/);
  assert.match(bearcat, /createPortal\([\s\S]*document\.body/);

  assert.match(
    styles,
    /\.swole-screen-scene\s*\{[^}]*position:\s*fixed;[^}]*z-index:\s*10000;[^}]*inset:\s*0;[^}]*overflow:\s*hidden;[^}]*pointer-events:\s*none;/,
  );
  assert.match(
    styles,
    /\.swole-screen-scene__figure\s*\{[^}]*position:\s*absolute;[^}]*z-index:\s*10;/,
    "the full-screen figure should remain above the z-index 8 flying-star layer",
  );
  assert.match(
    styles,
    /\.group-star-bearcat\.is-swole-action \.group-star-bearcat__figure--shown\s*\{[^}]*visibility:\s*hidden;/,
    "the local Swole must be hidden while its measured portal copy roams",
  );
  assert.match(
    bearcat,
    /presentation\.phase === "fanfare" && incomingStage && !isSwoleArrival/,
    "the local incoming stage must be omitted for the full-screen Swole arrival",
  );
  assert.match(styles, /\.swole-screen-scene__figure--arrival\s*\{[^}]*animation:\s*swoleScreenPowerUp\s+3\.1s/);
  assert.match(styles, /\.swole-screen-scene__figure--action\s*\{[^}]*animation:\s*swoleScreenRoam\s+3\.8s/);
  assert.match(styles, /\.swole-star-flight i\s*\{[\s\S]*animation:\s*swoleStarCatchThrow\s+3\.7s/);
  assert.match(styles, /@keyframes swoleStarCatchThrow\s*\{[\s\S]*var\(--swole-catch-x\)[\s\S]*var\(--swole-arc-x\)[\s\S]*var\(--swole-target-x\)/);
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

  const arrivalAction = styles.match(/\.swole-screen-scene__figure--arrival\s*\{([^}]*)\}/);
  const mascotAction = styles.match(/\.swole-screen-scene__figure--action\s*\{([^}]*)\}/);
  const starFlight = styles.match(/\.swole-star-flight i\s*\{([\s\S]*?)\}/);
  const flightCap = bearcat.match(/\.slice\(0, (\d+)\)/);
  assert.ok(arrivalAction && mascotAction && starFlight && flightCap);
  assert.match(bearcat, /delay:\s*0/, "all caught stars must meet Swole's mouth at once");
  const arrivalDuration = arrivalAction[1].match(
    /animation:\s*swoleScreenPowerUp\s+([\d.]+)(ms|s)/,
  );
  const mascotDuration = mascotAction[1].match(
    /animation:\s*swoleScreenRoam\s+([\d.]+)(ms|s)/,
  );
  const flightDuration = starFlight[1].match(
    /animation:\s*swoleStarCatchThrow\s+([\d.]+)(ms|s)/,
  );
  assert.ok(arrivalDuration && mascotDuration && flightDuration);
  const toMilliseconds = (value, unit) => Number(value) * (unit === "s" ? 1000 : 1);
  const latestFlightEnd = toMilliseconds(flightDuration[1], flightDuration[2]);
  assert.equal(Number(flightCap[1]), 6);
  const mascotCatchTime = toMilliseconds(mascotDuration[1], mascotDuration[2]) * 0.331;
  const starCatchTime = latestFlightEnd * 0.34;
  assert.ok(
    Math.abs(mascotCatchTime - starCatchTime) <= 1,
    "Swole and every incoming star must reach the shared mouth coordinate together",
  );
  assert.ok(
    toMilliseconds(mascotDuration[1], mascotDuration[2]) >= latestFlightEnd,
    "the primary mascot animation must not finish before the last thrown star reaches its column",
  );
  assert.ok(
    beary.BEARY_SEQUENCE_TIMING.swoleArrivalMs >= toMilliseconds(arrivalDuration[1], arrivalDuration[2]),
    "the arrival fallback must not cut off the full-screen power-up",
  );
  assert.ok(
    beary.BEARY_SEQUENCE_TIMING.swoleActionMs >= latestFlightEnd,
    "the Swole fallback timer must leave enough time for the last thrown star",
  );
  assert.equal(beary.BEARY_SEQUENCE_TIMING.swoleArrivalMs, 3250);
  assert.equal(beary.BEARY_SEQUENCE_TIMING.swoleActionMs, 4000);

  const powerUp = styles.match(/@keyframes swoleScreenPowerUp\s*\{([\s\S]*?)\n\}/)?.[1];
  const roam = styles.match(/@keyframes swoleScreenRoam\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(powerUp && roam);
  assert.match(powerUp, /var\(--swole-catch-anchor-x\)[\s\S]*var\(--swole-screen-scale\)/);
  assert.match(
    powerUp,
    /100%\s*\{[\s\S]*var\(--swole-home-x\)[\s\S]*var\(--swole-home-y\)[\s\S]*var\(--swole-home-scale\)/,
    "the power-up must return to the measured sidebar home position",
  );
  for (const waypoint of [
    "--swole-home-x",
    "--swole-catch-anchor-x",
    "--swole-throw-x",
  ]) {
    assert.match(roam, new RegExp(waypoint));
  }
  assert.match(
    roam,
    /100%\s*\{[\s\S]*var\(--swole-home-x\)[\s\S]*var\(--swole-home-y\)[\s\S]*var\(--swole-home-scale\)/,
    "roaming Swole must return to the measured sidebar home position",
  );
  assert.match(bearcat, /window\.addEventListener\("resize", updateLayout\)/);
  assert.match(bearcat, /document\.addEventListener\("fullscreenchange", updateLayout\)/);
  assert.match(bearcat, /new ResizeObserver\(updateLayout\)/);

  assert.match(
    styles,
    /\.swole-screen-scene\.motion-off\s*\{\s*display:\s*none !important/,
    "the body portal needs its own motion-off guard because it is outside the board shell",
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
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.swole-screen-scene\.motion-on \.swole-screen-scene__figure--arrival[\s\S]*animation:\s*swoleScreenPowerUp[^;]*!important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.swole-screen-scene\.motion-on \.swole-screen-scene__figure--action[\s\S]*animation:\s*swoleScreenRoam[^;]*!important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.swole-screen-scene\.motion-on \.swole-star-flight i[\s\S]*animation:\s*swoleStarCatchThrow[^;]*!important/,
  );
});
