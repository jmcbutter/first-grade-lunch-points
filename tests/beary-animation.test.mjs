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
  const [thresholdSource, poseSource, stageSource, animationSource] = await Promise.all([
    readFile(new URL("../app/beary-thresholds.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/swole-poses.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/beary-stages.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/beary-animation.ts", import.meta.url), "utf8"),
  ]);
  const thresholdUrl = javascriptDataUrl(thresholdSource);
  const poseUrl = javascriptDataUrl(poseSource);
  const linkedStageSource = stageSource
    .replaceAll('"./beary-thresholds"', JSON.stringify(thresholdUrl))
    .replaceAll('"./swole-poses"', JSON.stringify(poseUrl));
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

async function measureSwoleFaceCenterX(asset) {
  const contents = await readFile(
    new URL(`../public${asset.src}`, import.meta.url),
  );
  const { data, info } = await sharp(contents)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let weightedX = 0;
  let visibleFacePixels = 0;

  for (let y = 0; y < Math.floor(info.height * 0.65); y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const offset = (y * info.width + x) * 4;
      const red = data[offset];
      const green = data[offset + 1];
      const blue = data[offset + 2];
      const alpha = data[offset + 3];
      const channelRange = Math.max(red, green, blue) - Math.min(red, green, blue);
      if (alpha > 128 && red > 175 && green > 175 && blue > 175 && channelRange < 45) {
        weightedX += x;
        visibleFacePixels += 1;
      }
    }
  }

  assert.ok(visibleFacePixels > 500, `${asset.src} should have measurable face highlights`);
  return weightedX / visibleFacePixels;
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

test("Beary keeps the pre-snack size until the eating animation finishes", async () => {
  const bearcat = await readFile(
    new URL("../app/GroupStarBearcat.tsx", import.meta.url),
    "utf8",
  );

  assert.match(
    bearcat,
    /const shownFigureTotal = presentation\.phase === "feeding"\s*\? presentation\.completedTotal\s*:\s*visualTotal/,
    "the displayed growth total should not include newly awarded stars while Beary is eating them",
  );
  assert.match(
    bearcat,
    /const growth = stageGrowth\(shownStage, shownFigureTotal, thresholds, swoleBearyName\)/,
    "the mouth target should stay registered to Beary's pre-snack size during the feed",
  );
  assert.match(
    bearcat,
    /<BearyFigure\s+stage=\{shownStage\}\s+total=\{shownFigureTotal\}/,
    "the shown figure should grow only after the feeding phase advances",
  );
});

test("hidden projector tabs preserve new stars for the next visible Beary feeding sequence", async () => {
  const board = await readFile(
    new URL("../app/LunchStarsBoard.tsx", import.meta.url),
    "utf8",
  );

  assert.match(
    board,
    /const refreshFromLiveEvent = refreshVisibleBoard/,
    "a teacher-tab broadcast must not fetch and consume new scores while the projector is hidden",
  );
  assert.match(
    board,
    /if \(event\.key === LUNCH_STARS_STORAGE_KEY\) refreshVisibleBoard\(\)/,
    "the storage fallback must defer hidden-tab scores in the same way",
  );
  assert.doesNotMatch(board, /const refreshFromLiveEvent = \(\) => void refresh\(\)/);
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
    assert.ok(
      current.start - previous.end >= 0.06,
      `${current.stage} should have an obvious size step up from ${previous.stage}`,
    );
  }
});

test("resting Beary artwork stays optically centered throughout every growth range", async () => {
  const { BEARY_STAGE_ORDER, BEARY_STAGE_VISUALS } = await loadBearyAnimation();
  const frameWidth = 190;
  const frameHeight = frameWidth * 1310 / 1200;

  for (const stage of BEARY_STAGE_ORDER) {
    const visual = BEARY_STAGE_VISUALS[stage];
    for (const pose of ["closed", "open"]) {
      const contents = await readFile(
        new URL(`../public/beary-${stage}-${pose}.png`, import.meta.url),
      );
      const image = await sharp(contents)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let minX = image.info.width;
      let maxX = -1;

      for (let y = 0; y < image.info.height; y += 1) {
        for (let x = 0; x < image.info.width; x += 1) {
          if (image.data[(y * image.info.width + x) * 4 + 3] > 8) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
          }
        }
      }

      assert.ok(maxX >= minX, `${stage} ${pose} should contain visible mascot pixels`);
      const containScale = Math.min(
        frameWidth / image.info.width,
        frameHeight / image.info.height,
      );
      const visibleCenterOffset = (
        (minX + maxX + 1) / 2 - image.info.width / 2
      ) * containScale * visual.frameScale;

      for (const growth of [visual.growthStart, visual.growthEnd]) {
        const registeredCenterOffset = visual.sceneOffsetX + visibleCenterOffset * growth;
        assert.ok(
          Math.abs(registeredCenterOffset) <= 1,
          `${stage} ${pose} should remain within one pixel of the horizontal centerline`,
        );
      }
    }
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
    { baby: -2.2, toddler: -7.4, kid: -11.7, teen: -6, adult: -0.8, swole: 0.2 },
    "each stage should compensate for its artwork's uneven transparent margins",
  );
});

test("every Swole Beary keeps the shared catch-and-throw waypoints", async () => {
  const [{
    DEFAULT_SWOLE_BEARY,
    poseAnchorOffsetX,
    SWOLE_BEARIES,
    SWOLE_BEARY_ORDER,
    SWOLE_POSE_NAMES,
    SWOLE_POSE_SCENE_MS,
  }, { BEARY_SEQUENCE_TIMING }, styles] = await Promise.all([
    loadSwolePoses(),
    loadBearyAnimation(),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.deepEqual(
    [...SWOLE_BEARY_ORDER],
    ["classic", "cheer", "band", "football"],
    "the teacher's picker should offer every costume in a stable order",
  );
  assert.equal(
    DEFAULT_SWOLE_BEARY,
    "classic",
    "a school that never opens the picker keeps the Beary it already had",
  );
  assert.deepEqual(Object.keys(SWOLE_BEARIES), [...SWOLE_BEARY_ORDER]);

  assert.deepEqual(
    SWOLE_POSE_SCENE_MS,
    { arrival: 3100, action: 3800 },
    "every costume shares the original scene durations",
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

  // The roam and star-flight keyframes are shared, so no costume may move the
  // instant Beary catches a star, swallows it, or lets it go.
  const starCatchMs = 3700 * 0.34;
  for (const name of SWOLE_BEARY_ORDER) {
    const beary = SWOLE_BEARIES[name];
    assert.equal(beary.name, name);
    assert.ok(beary.label.length > 0 && beary.description.length > 0, `${name} needs picker copy`);
    assert.deepEqual(
      Object.keys(beary.poses),
      [...SWOLE_POSE_NAMES],
      `${name} should answer to every shared pose name`,
    );
    assert.deepEqual(
      Object.keys(beary.timelines).sort(),
      ["action", "arrival"],
      `${name} needs both scenes`,
    );

    for (const [mode, timeline] of Object.entries(beary.timelines)) {
      assert.ok(timeline.length > 0, `${name} ${mode} should have at least one pose`);
      assert.equal(timeline[0].startPercent, 0, `${name} ${mode} should begin at zero`);
      assert.equal(timeline.at(-1).endPercent, 100, `${name} ${mode} should fill the scene`);
      for (const [index, window] of timeline.entries()) {
        assert.ok(beary.poses[window.pose], `${name} ${mode} uses unknown pose ${window.pose}`);
        assert.ok(window.startPercent >= 0 && window.startPercent < 100);
        assert.ok(window.endPercent > 0 && window.endPercent <= 100);
        assert.ok(
          window.startPercent < window.endPercent,
          `${name} ${mode} ${window.pose} needs visible time`,
        );
        if (index > 0) {
          assert.equal(
            window.startPercent,
            timeline[index - 1].endPercent,
            `${name} ${mode} should not flash blank or overlap between poses`,
          );
        }
      }

      // Registration should hold every head on one centre line, or the figure
      // slides sideways as the frames swap.
      const offsets = timeline.map(({ pose }) => poseAnchorOffsetX(beary.poses[pose]));
      for (let index = 1; index < offsets.length; index += 1) {
        assert.ok(
          Math.abs(offsets[index] - offsets[index - 1]) <= 18,
          `${name} ${mode} jerks from ${timeline[index - 1].pose} to ${timeline[index].pose}`,
        );
      }
    }

    const openWindow = beary.timelines.action.find(({ pose }) => pose === "open");
    assert.ok(openWindow, `${name} needs an open-mouth pose for the star catch`);
    assert.ok(
      starCatchMs >= SWOLE_POSE_SCENE_MS.action * openWindow.startPercent / 100
        && starCatchMs <= SWOLE_POSE_SCENE_MS.action * openWindow.endPercent / 100,
      `${name} should have its mouth open at the shared 1,258 ms catch instant`,
    );

    const throwWindow = beary.timelines.action.find(({ pose }) => pose === "throw");
    assert.ok(throwWindow, `${name} needs a throw`);
    assert.equal(
      throwWindow.startPercent,
      58,
      `${name} should release the star at the shared throw waypoint`,
    );

    // Beary is parked at the catch anchor from 33.1% to 45% with the star
    // riding his mouth. Classic's frames are all registered on his face, so his
    // mouth stays put even as they swap; the costumes registered on a head or a
    // body have to hold one frame across the whole hold instead.
    if (name !== "classic") {
      const holding = beary.timelines.action.filter(
        ({ startPercent, endPercent }) => startPercent < 45 && endPercent > 33.1,
      );
      assert.equal(
        holding.length,
        1,
        `${name} swaps frames while the star is riding his mouth`,
      );
      assert.equal(holding[0].pose, "open", `${name} should hold its catch frame`);
      assert.ok(
        holding[0].startPercent <= 33.1 && holding[0].endPercent >= 45,
        `${name}'s catch frame should cover the whole hold`,
      );
    }
  }

  // A costume's flight path has to stay on screen, and it has to differ from the
  // others or the costumes all move the same way in different outfits.
  const roamSignatures = new Map();
  for (const name of SWOLE_BEARY_ORDER) {
    const { motion } = SWOLE_BEARIES[name];
    assert.equal(motion.roam.length, 4, `${name} needs all four free waypoints`);
    for (const [index, step] of motion.roam.entries()) {
      assert.ok(
        step.x >= 0.1 && step.x <= 0.9,
        `${name} waypoint ${index + 1} would leave the viewport at x=${step.x}`,
      );
      assert.ok(
        step.y >= 0.35 && step.y <= 0.95,
        `${name} waypoint ${index + 1} would leave the viewport at y=${step.y}`,
      );
      assert.ok(
        step.scaleOffset > -1 && step.scaleOffset <= 0,
        `${name} waypoint ${index + 1} should shrink Beary, never invert him`,
      );
      assert.ok(
        Math.abs(step.rotate) <= 25,
        `${name} waypoint ${index + 1} tilts ${step.rotate}deg`,
      );
    }
    assert.equal(motion.arrivalHopPx.length, 2, `${name} needs both arrival hops`);
    roamSignatures.set(name, JSON.stringify(motion.roam));
  }
  assert.equal(
    new Set(roamSignatures.values()).size,
    SWOLE_BEARY_ORDER.length,
    "each costume should travel its own path, not the same one in a new outfit",
  );

  assert.deepEqual(
    SWOLE_BEARIES.classic.motion,
    {
      roam: [
        { x: 0.12, y: 0.88, scaleOffset: -0.65, rotate: -7 },
        { x: 0.88, y: 0.7, scaleOffset: -0.35, rotate: 7 },
        { x: 0.12, y: 0.68, scaleOffset: -0.7, rotate: -9 },
        { x: 0.88, y: 0.52, scaleOffset: -0.55, rotate: 8 },
      ],
      settle: { dropPx: 16, scaleOffset: -0.16, rotate: -3 },
      release: { scaleOffset: -0.52, rotate: 10 },
      arrivalHopPx: [4, -3],
    },
    "the original Swole should still fly exactly the path he always has",
  );

  // Each costume's path has to travel the way its artwork is drawn moving.
  // Football sets low at the line, then breaks left the way sprites 4 and 5 lean.
  const footballRoam = SWOLE_BEARIES.football.motion.roam;
  assert.ok(
    footballRoam[0].y > footballRoam[1].y && footballRoam[1].y > footballRoam[2].y,
    "Football should come up off the line rather than sweeping level",
  );
  assert.ok(
    footballRoam[0].x > footballRoam[1].x && footballRoam[1].x > footballRoam[2].x,
    "Football should break to the left, the way his carry and leap are drawn",
  );
  assert.ok(
    SWOLE_BEARIES.football.motion.arrivalHopPx.every((hop) => hop < 0),
    "Football should leave the ground when he leaps into his arrival",
  );

  // Cheer runs one tumbling pass left to right: the cartwheel and the backflip
  // travel the same way, so every waypoint has to keep moving rightward. Going
  // out right and coming back left is what made it read as a slide, not a pass.
  const cheerMotion = SWOLE_BEARIES.cheer.motion;
  const cheerRoam = cheerMotion.roam;
  assert.ok(cheerMotion.midFlight, "Cheer's backflip needs its own waypoint");
  const cheerPass = [
    cheerRoam[0].x,
    cheerRoam[1].x,
    cheerMotion.midFlight.x,
    cheerRoam[2].x,
  ];
  for (let index = 1; index < cheerPass.length; index += 1) {
    assert.ok(
      cheerPass[index] > cheerPass[index - 1],
      `Cheer doubles back at waypoint ${index + 1} (${cheerPass[index - 1]} -> ${cheerPass[index]})`,
    );
  }
  assert.ok(
    cheerMotion.midFlight.y < Math.min(cheerRoam[0].y, cheerRoam[1].y, cheerRoam[2].y),
    "the backflip should peak above the rest of the pass",
  );

  // The costumes that stage nothing between the swallow and the throw must not
  // gain a waypoint, or their old straight glide changes shape.
  for (const name of ["classic", "band", "football"]) {
    assert.equal(
      SWOLE_BEARIES[name].motion.midFlight,
      undefined,
      `${name} should keep gliding straight from the swallow to the throw`,
    );
  }

  // A marcher holds his line and covers ground in one direction.
  const bandRoam = SWOLE_BEARIES.band.motion.roam;
  assert.ok(
    bandRoam[0].x < bandRoam[1].x && bandRoam[1].x < bandRoam[2].x,
    "the drummer should march steadily to the right",
  );
  assert.ok(
    bandRoam.slice(0, 3).every((step) => Math.abs(step.rotate) <= 8),
    "the drummer should stay close to upright",
  );

  const classicPoses = SWOLE_BEARIES.classic.poses;
  assert.deepEqual(
    Object.fromEntries(
      SWOLE_POSE_NAMES.map((pose) => [pose, {
        src: classicPoses[pose].src,
        visualScale: classicPoses[pose].visualScale,
        registrationOffsetX: classicPoses[pose].registrationOffsetX,
      }]),
    ),
    {
      closed: { src: "/beary-swole-sprite-closed.webp", visualScale: 1, registrationOffsetX: 0 },
      open: { src: "/beary-swole-sprite-open.webp", visualScale: 1, registrationOffsetX: -10 },
      "power-up": { src: "/beary-swole-sprite-power-up.webp", visualScale: 1.1, registrationOffsetX: -5 },
      gulp: { src: "/beary-swole-sprite-gulp.webp", visualScale: 1.1, registrationOffsetX: 5 },
      windup: { src: "/beary-swole-sprite-windup.webp", visualScale: 1.1, registrationOffsetX: 25 },
      punch: { src: "/beary-swole-sprite-punch.webp", visualScale: 1.1, registrationOffsetX: -1 },
      throw: { src: "/beary-swole-sprite-throw.webp", visualScale: 1.1, registrationOffsetX: -71 },
      victory: { src: "/beary-swole-sprite-victory.webp", visualScale: 1.1, registrationOffsetX: -24 },
    },
    "the original eight-frame manifest should survive the costume change untouched",
  );
  assert.deepEqual(SWOLE_BEARIES.classic.timelines.arrival, [
    { pose: "power-up", startPercent: 0, endPercent: 45 },
    { pose: "windup", startPercent: 45, endPercent: 88 },
    { pose: "closed", startPercent: 88, endPercent: 100 },
  ]);
  assert.deepEqual(SWOLE_BEARIES.classic.timelines.action, [
    { pose: "power-up", startPercent: 0, endPercent: 33.1 },
    { pose: "open", startPercent: 33.1, endPercent: 35.5 },
    { pose: "gulp", startPercent: 35.5, endPercent: 45 },
    { pose: "windup", startPercent: 45, endPercent: 58 },
    { pose: "throw", startPercent: 58, endPercent: 81 },
    { pose: "closed", startPercent: 81, endPercent: 100 },
  ], "the classic action should match the first sprite sequence from commit 4fd61e2");

  // Every costume now has its own sprite sheet, and each has to tell its own
  // story rather than reskinning the classic one.
  const classicAction = SWOLE_BEARIES.classic.timelines.action.map(({ pose }) => pose);
  const actionStories = new Map();
  for (const name of SWOLE_BEARY_ORDER) {
    actionStories.set(name, SWOLE_BEARIES[name].timelines.action.map(({ pose }) => pose).join(">"));
  }
  for (const name of ["cheer", "band", "football"]) {
    assert.notDeepEqual(
      SWOLE_BEARIES[name].timelines.action.map(({ pose }) => pose),
      classicAction,
      `${name} should get its own celebration, not the classic one in a new outfit`,
    );
  }

  const spriteCounts = { classic: 8, cheer: 8, band: 7, football: 7 };
  for (const [name, count] of Object.entries(spriteCounts)) {
    assert.equal(
      new Set(Object.values(SWOLE_BEARIES[name].poses).map(({ src }) => src)).size,
      count,
      `${name} should use all ${count} of its sprites and no others`,
    );
  }

  // Each numbered set plays first sprite to last, then settles on the still the
  // sidebar rests on. Reordering a costume's frames is the thing most likely to
  // get lost in a later edit, so it is pinned here rather than described.
  const spriteNumber = (src) => {
    const match = src.match(/-sprite-(\d+)\.webp$/u);
    return match ? Number(match[1]) : null;
  };
  for (const name of ["cheer", "band", "football"]) {
    const beary = SWOLE_BEARIES[name];
    const rest = beary.stageFrames.closed.src;
    assert.equal(
      spriteNumber(rest),
      null,
      `${name} should rest on its base still, not on a sprite`,
    );
    assert.equal(
      beary.portrait.src,
      rest,
      `${name}'s picker should show the still the board rests on`,
    );

    for (const [mode, timeline] of Object.entries(beary.timelines)) {
      const frames = timeline.map(({ pose }) => beary.poses[pose].src);
      assert.equal(
        frames.at(-1),
        rest,
        `${name} ${mode} should settle back onto its base still`,
      );
      const numbers = frames.slice(0, -1).map(spriteNumber);
      assert.ok(
        numbers.every((n) => n !== null),
        `${name} ${mode} should play sprites, not the base still, before settling`,
      );
      // Consecutive repeats are fine; going backwards is not.
      for (let i = 1; i < numbers.length; i += 1) {
        assert.ok(
          numbers[i] >= numbers[i - 1],
          `${name} ${mode} plays sprite ${numbers[i]} after ${numbers[i - 1]}`,
        );
      }
      assert.equal(
        numbers[0],
        1,
        `${name} ${mode} should open on its first sprite`,
      );
    }

    // The action has to reach the last sprite, or the set's finish never shows.
    const actionNumbers = beary.timelines.action
      .map(({ pose }) => spriteNumber(beary.poses[pose].src))
      .filter((n) => n !== null);
    const available = Math.max(
      ...Object.values(beary.poses).map(({ src }) => spriteNumber(src) ?? 0),
    );
    assert.equal(
      Math.max(...actionNumbers),
      available,
      `${name}'s celebration should finish on sprite ${available}`,
    );
  }

  // The picker has to show the artwork the board will actually use, or a
  // teacher chooses one Beary and a different one turns up.
  for (const name of SWOLE_BEARY_ORDER) {
    const beary = SWOLE_BEARIES[name];
    const own = new Set([
      ...Object.values(beary.poses).map(({ src }) => src),
      beary.stageFrames.closed.src,
      beary.stageFrames.open.src,
    ]);
    assert.ok(
      own.has(beary.portrait.src),
      `${name}'s picker portrait should come from its own sprite set`,
    );
  }

  // The sidebar contains both frames in one box, so a costume whose two frames
  // disagree on shape would make Beary resize when they swap. (Swole's resting
  // frame is the one the sidebar actually shows; the open frame is kept in step
  // with it because `.is-swole-action` hides the sidebar figure mid-celebration.)
  for (const name of SWOLE_BEARY_ORDER) {
    const { closed, open } = SWOLE_BEARIES[name].stageFrames;
    const closedRatio = closed.width / closed.height;
    const openRatio = open.width / open.height;
    assert.ok(
      Math.abs(closedRatio - openRatio) / closedRatio <= 0.02,
      `${name} chomps between frames shaped ${closedRatio.toFixed(3)} and ${openRatio.toFixed(3)}`,
    );
  }

  // Every declared frame must exist on disk at the size and transparency claimed.
  const declared = new Map();
  for (const name of SWOLE_BEARY_ORDER) {
    const beary = SWOLE_BEARIES[name];
    for (const asset of [
      ...Object.values(beary.poses),
      beary.portrait,
      beary.stageFrames.closed,
      beary.stageFrames.open,
    ]) {
      declared.set(asset.src, asset);
    }
  }
  for (const [src, asset] of declared) {
    const metadata = await sharp(
      await readFile(new URL(`../public${src}`, import.meta.url)),
    ).metadata();
    assert.equal(metadata.width, asset.width, `${src} should match its declared width`);
    assert.equal(metadata.height, asset.height, `${src} should match its declared height`);
    assert.equal(metadata.hasAlpha, true, `${src} should keep a transparent background`);
    if (asset.anchorCenterX !== undefined) {
      assert.ok(
        asset.anchorCenterX > 0 && asset.anchorCenterX < asset.width,
        `${src} should declare an anchor inside its canvas`,
      );
    }
  }

  // Classic anchors on his face, and his sprites are plain enough to measure,
  // which keeps the declared anchors honest for the one costume that can be
  // checked automatically.
  for (const pose of SWOLE_POSE_NAMES) {
    const asset = classicPoses[pose];
    const measured = await measureSwoleFaceCenterX(asset);
    assert.ok(
      Math.abs(measured - asset.anchorCenterX) <= 2,
      `classic ${pose} declares anchorCenterX ${asset.anchorCenterX} but measures ${measured.toFixed(1)}`,
    );
  }

  // Cheer tumbles, so her poses anchor on the middle of her artwork instead of
  // her head; that anchor has to match what is actually drawn on the canvas.
  for (const [pose, asset] of Object.entries(SWOLE_BEARIES.cheer.poses)) {
    const { data, info } = await sharp(
      await readFile(new URL(`../public${asset.src}`, import.meta.url)),
    ).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let minX = info.width;
    let maxX = -1;
    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        if (data[(y * info.width + x) * 4 + 3] <= 16) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    const drawnCentre = (minX + maxX) / 2;
    assert.ok(
      Math.abs(drawnCentre - asset.anchorCenterX) <= 2,
      `cheer ${pose} declares anchorCenterX ${asset.anchorCenterX} but its artwork centres on ${drawnCentre.toFixed(1)}`,
    );
  }

  const publicSpriteFiles = (await readdir(new URL("../public/", import.meta.url)))
    // `beary-swole-sprite-<pose>.webp` for Classic, `beary-swole-<costume>-sprite-<n>.webp` for the rest.
    .filter((filename) => /^beary-swole-(sprite-[a-z-]+|[a-z]+-sprite-\d+)\.webp$/.test(filename))
    .sort();
  const manifestSpriteFiles = [...new Set(
    SWOLE_BEARY_ORDER.flatMap((name) =>
      Object.values(SWOLE_BEARIES[name].poses).map(({ src }) => src.slice(1)),
    ),
  )].filter((filename) => /sprite/.test(filename)).sort();
  assert.deepEqual(
    manifestSpriteFiles,
    publicSpriteFiles,
    "every production Swole sprite should be declared in a runtime manifest",
  );

  const roamingKeyframes = styles.match(/@keyframes swoleScreenRoam\s*\{([\s\S]*?)\n\}/)?.[1];
  const starFlightKeyframes = styles.match(/@keyframes swoleStarCatchThrow\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(roamingKeyframes && starFlightKeyframes);

  const homeStart = getKeyframeStep(roamingKeyframes, 0);
  assert.match(homeStart, /var\(--swole-home-x\)/);
  assert.match(homeStart, /var\(--swole-home-y\)/);
  // The four free waypoints are the costume's own; the shared keyframes only
  // say when they happen, never where.
  for (const [percent, index] of [[8, 1], [19, 2], [70, 3], [81, 4]]) {
    const step = getKeyframeStep(roamingKeyframes, percent);
    for (const axis of ["x", "y", "scale", "rotate"]) {
      assert.match(step, new RegExp(`var\\(--swole-step-${index}-${axis}\\)`));
    }
  }
  for (const percent of [33.1, 45]) {
    const catchStep = getKeyframeStep(roamingKeyframes, percent);
    assert.match(catchStep, /var\(--swole-catch-anchor-x\)/);
    assert.match(catchStep, /var\(--swole-catch-anchor-y\)/);
  }
  const settleStep = getKeyframeStep(roamingKeyframes, 45);
  assert.match(settleStep, /var\(--swole-settle-drop\)/);
  assert.match(settleStep, /var\(--swole-settle-scale\)/);
  assert.match(settleStep, /var\(--swole-settle-rotate\)/);
  const throwStep = getKeyframeStep(roamingKeyframes, 58);
  assert.match(throwStep, /var\(--swole-throw-x\)/);
  assert.match(throwStep, /var\(--swole-throw-y\)/);
  assert.match(throwStep, /var\(--swole-release-scale\)/);
  assert.match(throwStep, /var\(--swole-release-rotate\)/);

  const arrivalKeyframes = styles.match(/@keyframes swoleScreenPowerUp\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(arrivalKeyframes);
  assert.match(getKeyframeStep(arrivalKeyframes, 48), /var\(--swole-arrival-hop-1\)/);
  assert.match(getKeyframeStep(arrivalKeyframes, 56), /var\(--swole-arrival-hop-2\)/);

  const starCatch = getKeyframeStep(starFlightKeyframes, 34);
  assert.match(starCatch, /var\(--swole-catch-x\)/);
  assert.match(starCatch, /var\(--swole-catch-y\)/);
  const starHeld = getKeyframeStep(starFlightKeyframes, 48);
  assert.match(starHeld, /var\(--swole-catch-x\)/);
  assert.match(starHeld, /var\(--swole-catch-y\)/);
  const starRelease = getKeyframeStep(starFlightKeyframes, 68);
  assert.match(starRelease, /opacity:\s*1/);
  assert.match(starRelease, /var\(--swole-arc-x\)/);
  assert.match(starRelease, /var\(--swole-arc-y\)/);

  const targetArrival = getKeyframeStep(starFlightKeyframes, 92);
  assert.match(targetArrival, /var\(--swole-target-x\)/);
  assert.match(targetArrival, /var\(--swole-target-y\)/);
  const flightEnd = getKeyframeStep(starFlightKeyframes, 100);
  assert.match(flightEnd, /opacity:\s*0/);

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
  assert.match(bearcat, /const beary = swoleBeary\(swoleBearyName\)/);
  assert.match(bearcat, /const poseWindows = beary\.timelines\[mode\]/);
  assert.match(bearcat, /poseWindows\.map\(\(\{ pose, startPercent, endPercent \}, index\) =>/);
  assert.match(bearcat, /const asset = beary\.poses\[pose\]/);
  assert.match(bearcat, /data-swole-pose=\{pose\}/);
  assert.match(bearcat, /src=\{asset\.src\}/);
  assert.match(bearcat, /width=\{asset\.width\}/);
  assert.match(bearcat, /height=\{asset\.height\}/);
  assert.match(bearcat, /"--swole-pose-scale": asset\.visualScale/);
  assert.match(
    bearcat,
    /"--swole-pose-x": `\$\{poseRegistrationPercent\(asset\)\}%`/,
    "the nudge must be scaled by how the frame is contained, not by its raw canvas width",
  );
  assert.match(
    styles,
    /\.swole-screen-scene__pose\s*\{[^}]*translate:\s*var\(--swole-pose-x, 0\) 0;[^}]*scale:\s*var\(--swole-pose-scale, 1\)/,
    "each normalized frame should apply its horizontal registration and scale",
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
    /useEffect\(\(\) => \{[\s\S]*spritePreloads\.current = swoleSpriteSources\(swoleBearyName\)\s*\.map\(\(src\) => \{[\s\S]*new window\.Image\(\)[\s\S]*sprite\.src = src[\s\S]*return sprite[\s\S]*\}\);[\s\S]*\}, \[swoleBearyName\]\);/,
    "the chosen Beary's frames preload on mount, and again only when it changes",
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
  assert.match(
    bearcat,
    /steps: swoleBearyMotion\(swoleBearyName\)\.roam\.map\(\(step\) => \(\{[\s\S]*viewportWidth \* step\.x[\s\S]*viewportHeight \* step\.y/,
    "the roaming waypoints should scale with the viewport, not sit at fixed pixels",
  );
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
    "settle-drop",
    "settle-scale",
    "settle-rotate",
    "release-scale",
    "release-rotate",
    "arrival-hop-1",
    "arrival-hop-2",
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
  // The four waypoint variables are emitted per step rather than written out.
  for (const axis of ["x", "y", "scale", "rotate"]) {
    assert.match(
      bearcat,
      new RegExp(`--swole-step-\\$\\{index \\+ 1\\}-${axis}`),
    );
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
    /const hadScoreBaseline = !groupChanged && previousMetrics\.current\.size > 0[\s\S]*animate:\s*hadScoreBaseline\s*&&\s*motionEnabledRef\.current/,
  );
  assert.match(board, /groupChanged[\s\S]*type: "SNAP"/);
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
