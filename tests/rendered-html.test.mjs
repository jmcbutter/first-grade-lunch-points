import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render(pathname = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

function cssDeclarationBlocks(styles, selector) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...styles.matchAll(new RegExp(`${escapedSelector}\\s*\\{([^{}]*)\\}`, "g"))]
    .map((match) => match[1]);
}

test("server-renders the app-wide Lunch Stars password gate", async () => {
  const response = await render("/");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Lunch Stars<\/title>/i);
  assert.match(html, /class="app-gate"/i);
  assert.match(html, /Lunch Stars is ready!/i);
  assert.match(html, /School password/i);
  assert.match(html, /id="app-password"[^>]*type="password"/i);
  assert.match(html, /Show password/i);
  assert.match(html, /beary-baby-closed\.png/i);
  assert.doesNotMatch(html, /projector-stage|teacher-dashboard|Sunny Bunnies/i);
  assert.doesNotMatch(html, /APP_PASSWORD|TEACHER_PIN|SESSION_SECRET|LD2026/i);
});

test("live awards drop every exact star straight down into a bottom-stacked tower", async () => {
  const [board, tower, teacher, liveBridge, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/StarTower.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(board, /window\.setInterval\(refreshVisibleBoard, 1500\)/);
  assert.match(board, /requestId !== refreshSequence\.current/);
  assert.match(board, /vertical-leaderboard/);
  assert.match(board, /data-density=\{classes\.length <= 6 \? "roomy"/);
  assert.match(board, /leaderboard-lane.*is-new-star/);
  assert.match(board, /--tower-min-height/);
  assert.match(board, /<StarTower[\s\S]*scaleCount=\{maxScore\}[\s\S]*awardDelta=\{awardDelta\}/);
  assert.match(board, /aria-live="polite" aria-atomic="true"/);
  assert.doesNotMatch(board, /kid-award-scene|StarTrack|StarTrail/);
  assert.match(tower, /star-tower/);
  assert.match(tower, /Array\.from\(\{ length: safeCount \}/);
  assert.match(tower, /className=\{`star-tower__star\$\{isNew \? " is-new"/);
  assert.match(tower, /star-tower__glyph/);
  assert.match(tower, /star-tower__symbol/);
  assert.match(tower, /star-tower__symbol">⭐<\/span>/);
  assert.doesNotMatch(tower, /star-tower__face/);
  assert.match(tower, /star-tower__confetti/);
  assert.doesNotMatch(tower, /star-tower__line|star-tower__floor/);
  assert.doesNotMatch(styles, /\.star-tower__(?:line|floor)\b/);
  const towerHeight = tower.match(/export const STAR_TOWER_MIN_HEIGHT\s*=\s*(\d+)/);
  assert.ok(towerHeight, "StarTower should export its minimum display height");
  assert.ok(
    Number(towerHeight[1]) >= 440,
    "classroom lanes should be meaningfully taller than the former 330px towers",
  );
  assert.match(
    tower,
    /Math\.min\(Math\.max\(0, Math\.floor\(awardDelta\)\), safeCount, 12\)/,
  );
  assert.match(tower, /const safeScaleCount = Math\.max\(safeCount, Math\.floor\(scaleCount\)\)/);
  assert.match(tower, /towerMetrics\(safeScaleCount\)/);
  assert.match(tower, /const fitRatio = safeScaleCount <= 1 \? 0 : index \/ \(safeScaleCount - 1\)/);
  assert.match(tower, /const bottom = `min\(/);
  assert.match(tower, /"--tower-star-bottom": bottom/);
  assert.match(
    tower,
    /"--tower-drop-start": "calc\(var\(--tower-star-bottom\) - var\(--tower-height\) - 16px\)"/,
  );
  assert.match(tower, /--tower-drop-delay/);
  assert.doesNotMatch(tower, /TRACK_SIZE|completedTracks|activeCount|\+\{?remainder/i);
  assert.match(teacher, /announceLunchStarsChange\("points-awarded"/);
  assert.match(teacher, /justAwarded=/);
  assert.match(liveBridge, /BroadcastChannel/);
  assert.match(liveBridge, /localStorage\.setItem/);
  assert.match(styles, /\.leaderboard-lane\s*\{[\s\S]*--tower-height:\s*clamp\(var\(--tower-min-height/);
  assert.match(styles, /\.leaderboard-lane\s*\{[\s\S]*grid-template-rows:\s*var\(--tower-height\)/);
  assert.match(styles, /\.star-tower\s*\{[\s\S]*height:\s*var\(--tower-height\)/);
  assert.match(styles, /\.star-tower__star\s*\{[\s\S]*bottom:\s*var\(--tower-star-bottom\)/);
  assert.match(
    styles,
    /\.star-tower__symbol\s*\{[\s\S]*Segoe UI Emoji[\s\S]*drop-shadow/,
  );
  assert.match(
    styles,
    /\.star-tower__star\.is-new \.star-tower__glyph\s*\{[\s\S]*animation:\s*starTowerDrop/,
  );
  assert.match(
    styles,
    /\.star-tower__confetti i\s*\{[\s\S]*animation:\s*starTowerConfetti[^;]*calc\(890ms \+ var\(--tower-drop-delay\)\)/,
  );
  assert.match(
    styles,
    /@keyframes starTowerDrop\s*\{[\s\S]*translateY\(var\(--tower-drop-start\)\)[\s\S]*100%[^}]*translateY\(0\)/,
  );
  assert.match(styles, /@keyframes starTowerConfetti/);
});

test("projector layout keeps every lane on one baseline and adapts for smaller screens", async () => {
  const [board, teacher, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(
    board,
    /<section className="projector-stage"[\s\S]*<div className="projector-stage__main">[\s\S]*<p className="scoreboard-date eyebrow">[\s\S]*<div className="scoreboard-toolbar">/,
  );
  assert.match(
    board,
    /<div className="scoreboard-toolbar">[\s\S]*<\/div>\s*<section className="scoreboard"/,
  );
  assert.doesNotMatch(board, /scoreboard-intro|scoreboard-kind-row/);
  assert.doesNotMatch(board, /brand__sun|label:\s*"5 lunches"/);
  assert.doesNotMatch(teacher, /brand__sun/);
  assert.match(board, /id:\s*"week"[^}]*label:\s*"This week"/);
  assert.doesNotMatch(board, /id:\s*"month"|MonthJourneyBoard|This month/);
  assert.match(board, /<VerticalLeaderboard[\s\S]*timeframe=\{timeframe\}/);
  assert.match(
    board,
    /function VerticalLeaderboard[\s\S]*metricFor\(classroom, timeframe\)[\s\S]*count=\{score\}/,
  );
  const summaryStart = board.indexOf('<aside className="school-summary"');
  const summaryEnd = board.indexOf("</aside>", summaryStart);
  assert.ok(summaryStart >= 0 && summaryEnd > summaryStart);
  const summarySource = board.slice(summaryStart, summaryEnd);
  assert.match(summarySource, /<GroupStarBearcat/);
  assert.doesNotMatch(summarySource, /<GroupStarBucket/);
  assert.doesNotMatch(summarySource, /kind-choice-pictures/);
  assert.match(
    styles,
    /\.projector-stage\s*\{[\s\S]*grid-template-columns:\s*minmax\(0, 1fr\) 230px/,
  );
  assert.match(
    styles,
    /\.scoreboard-toolbar\s*\{[^}]*display:\s*flex[^}]*justify-content:\s*center/,
  );
  assert.match(
    styles,
    /\.projector-stage \.timeframe-tabs\s*\{[^}]*width:\s*min\(430px, 100%\)/,
  );
  assert.match(
    styles,
    /\.scoreboard-date\s*\{[^}]*margin:\s*-5px 0 11px/,
  );
  assert.match(
    styles,
    /@media \(min-width: 901px\)[\s\S]*?\.projector-stage\s*\{[^}]*grid-template-rows:\s*auto auto minmax\(0, 1fr\)[^}]*row-gap:\s*0[^}]*\}[\s\S]*?\.projector-stage__main\s*\{[^}]*display:\s*contents[^}]*\}[\s\S]*?\.school-summary\s*\{[^}]*grid-column:\s*2[^}]*grid-row:\s*2 \/ 4/,
  );
  assert.match(
    styles,
    /\.brand strong\s*\{[^}]*font-size:\s*clamp\(1\.55rem, 2\.2vw, 1\.9rem\)/,
  );
  assert.match(
    styles,
    /\.vertical-leaderboard\s*\{[\s\S]*grid-template-columns:\s*repeat\(var\(--lane-count\), minmax\(0, 1fr\)\)[\s\S]*overflow:\s*visible/,
  );
  assert.match(styles, /\.vertical-leaderboard\[data-density="crowded"\]/);
  assert.match(
    styles,
    /@media \(max-width: 1180px\)[\s\S]*\.vertical-leaderboard[\s\S]*overflow-x:\s*auto[\s\S]*scroll-snap-type:\s*x proximity/,
  );
  assert.match(
    styles,
    /@media \(max-width: 760px\)[\s\S]*\.vertical-leaderboard[\s\S]*minmax\(152px, 58vw\)/,
  );
  assert.match(
    styles,
    /:fullscreen \.projector-stage\s*\{[^}]*grid-template-rows:\s*auto auto minmax\(0, 1fr\)[^}]*gap:\s*0 10px[^}]*height:\s*calc\(100vh - 58px\)/,
  );
  assert.match(
    styles,
    /:fullscreen \.projector-stage__main\s*\{[^}]*display:\s*contents/,
  );
  assert.match(
    styles,
    /:fullscreen \.projector-stage \.scoreboard\s*\{[\s\S]*max-height:\s*none[\s\S]*overflow:\s*auto/,
  );
  assert.match(
    styles,
    /:fullscreen \.scoreboard-date\s*\{[^}]*display:\s*block[^}]*margin:\s*-5px 0 11px/,
  );
  assert.match(
    styles,
    /:fullscreen \.school-summary\s*\{[^}]*grid-column:\s*2[^}]*grid-row:\s*2 \/ 4/,
  );
  assert.match(
    styles,
    /:fullscreen \.vertical-leaderboard\s*\{[^}]*overflow-x:\s*auto[^}]*overflow-y:\s*hidden/,
  );
  assert.match(
    styles,
    /:fullscreen \.leaderboard-lane\s*\{[^}]*--tower-height:\s*max\(var\(--tower-min-height, 440px\), calc\(100vh - 303px\)\)/,
  );
  assert.match(
    styles,
    /\.leaderboard-lane__identity\s*\{[\s\S]*width:\s*100%/,
  );
  assert.match(
    styles,
    /\.leaderboard-lane__identity h2\s*\{[\s\S]*font-size:\s*clamp\(1rem,[^;]*1\.34rem\)[\s\S]*text-overflow:\s*ellipsis[\s\S]*white-space:\s*nowrap/,
  );
  assert.match(board, /<h2 title=\{classroom\.name\}>\{classroom\.name\}<\/h2>/);
  assert.doesNotMatch(
    board,
    /leaderboard-lane__identity[\s\S]{0,160}<span aria-hidden/,
  );
});

test("the complete teacher workflow stays usable on narrow phones", async () => {
  const styles = await readFile(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );
  const mobileStyles = styles.slice(
    styles.indexOf("/* Keep the complete teacher workflow comfortable on phones"),
  );

  assert.match(
    mobileStyles,
    /@media \(max-width: 760px\)[\s\S]*?\.teacher-dashboard\s*\{[^}]*overflow-x:\s*clip/,
  );
  assert.match(
    mobileStyles,
    /\.teacher-topbar\s*\{[^}]*position:\s*sticky[^}]*backdrop-filter:\s*blur/,
  );
  assert.match(
    styles,
    /\.award-dock\s*\{[^}]*position:\s*fixed[^}]*left:\s*50%[^}]*bottom:\s*max\(12px, env\(safe-area-inset-bottom\)\)/,
  );
  assert.match(
    mobileStyles,
    /\.award-dock\s*\{[^}]*width:\s*calc\(100vw - 20px\)/,
  );
  assert.match(
    mobileStyles,
    /\.teacher-class-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/,
  );
  assert.match(
    mobileStyles,
    /@media \(max-width: 520px\)[\s\S]*?\.teacher-topbar > div\s*\{[^}]*width:\s*100%[^}]*flex-direction:\s*row/,
  );
  assert.match(
    mobileStyles,
    /\.lunch-group-switcher__choices\s*\{[^}]*repeat\(3, minmax\(76px, 1fr\)\)[^}]*overflow-x:\s*auto/,
  );
  assert.match(
    mobileStyles,
    /\.beary-stage-grid\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/,
  );
  assert.match(
    mobileStyles,
    /\.add-classroom-action button\s*\{[^}]*width:\s*100%/,
  );
});

test("shared UI artwork and controls use centered two-axis registration", async () => {
  const styles = await readFile(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );
  const expectCenteredRule = (selector, patterns) => {
    const rules = cssDeclarationBlocks(styles, selector);
    assert.ok(
      rules.some((rule) => patterns.every((pattern) => pattern.test(rule))),
      `${selector} should center its visible content on both axes`,
    );
  };

  expectCenteredRule(".classroom-avatar img", [
    /object-fit:\s*contain/,
    /object-position:\s*50% 50%/,
  ]);
  for (const selector of [
    ".classroom-avatar__emoji",
    ".star-tower__glyph",
    ".star-tower__symbol",
  ]) {
    expectCenteredRule(selector, [
      /display:\s*grid/,
      /width:\s*100%/,
      /height:\s*100%/,
      /place-items:\s*center/,
    ]);
  }
  expectCenteredRule(".leaderboard-lane__class", [
    /align-content:\s*center/,
    /justify-items:\s*center/,
    /padding-top:\s*0/,
  ]);
  expectCenteredRule(".school-summary__total", [
    /align-items:\s*center/,
    /justify-items:\s*center/,
    /justify-content:\s*center/,
  ]);
  expectCenteredRule(".teacher-class-card__score", [/align-items:\s*center/]);
  expectCenteredRule(".board-footer", [
    /justify-content:\s*center/,
    /text-align:\s*center/,
  ]);
  expectCenteredRule(".star-tower__symbol", [
    /translate:\s*-3px 0/,
  ]);
});

test("Beary's sidebar stacking context stays above the leaderboard without clipping at any viewport", async () => {
  const [board, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  const summaryStart = board.indexOf('<aside className="school-summary"');
  const summaryEnd = board.indexOf("</aside>", summaryStart);
  assert.ok(summaryStart >= 0 && summaryEnd > summaryStart);
  assert.match(
    board.slice(summaryStart, summaryEnd),
    /<GroupStarBearcat/,
    "the elevated sidebar must be Beary's direct layout ancestor",
  );

  const summaryRules = cssDeclarationBlocks(styles, ".school-summary");
  const scoreboardRules = cssDeclarationBlocks(styles, ".scoreboard");
  const mascotRootRules = cssDeclarationBlocks(styles, ".group-star-bearcat");
  const mascotStageRules = cssDeclarationBlocks(styles, ".group-star-bearcat__stage");
  const projectorRules = cssDeclarationBlocks(styles, ".projector-stage");

  const summaryStackingRule = summaryRules.find((rule) => (
    /position:\s*relative/.test(rule)
    && /z-index:\s*\d+/.test(rule)
    && /overflow:\s*visible/.test(rule)
  ));
  assert.ok(
    summaryStackingRule,
    "the sidebar grid item itself must establish an unclipped stacking layer",
  );

  const summaryZIndex = Number(summaryStackingRule.match(/z-index:\s*(\d+)/)?.[1]);
  const scoreboardZIndex = Number(
    scoreboardRules.find((rule) => /z-index:\s*\d+/.test(rule))
      ?.match(/z-index:\s*(\d+)/)?.[1],
  );
  assert.ok(
    Number.isFinite(summaryZIndex)
      && Number.isFinite(scoreboardZIndex)
      && summaryZIndex > scoreboardZIndex,
    "Beary's ancestor stacking layer must outrank the leaderboard, not only its local mascot layer",
  );

  assert.ok(
    mascotRootRules.some((rule) => /isolation:\s*isolate/.test(rule) && /overflow:\s*visible/.test(rule)),
    "Beary's local stacking context should remain unclipped",
  );
  assert.ok(
    mascotStageRules.some((rule) => /overflow:\s*visible/.test(rule)),
    "the growing artwork must be able to escape its fixed-height stage",
  );

  for (const [name, rules] of [
    ["sidebar", summaryRules],
    ["mascot root", mascotRootRules],
    ["mascot stage", mascotStageRules],
    ["projector stage", projectorRules],
  ]) {
    assert.ok(
      rules.every((rule) => !/overflow(?:-x|-y)?:\s*(?:hidden|clip)\b/.test(rule)),
      `${name} must not clip Beary in desktop, responsive, or full-screen rules`,
    );
  }

  const laterSummaryZIndexes = summaryRules
    .slice(summaryRules.indexOf(summaryStackingRule) + 1)
    .flatMap((rule) => [...rule.matchAll(/z-index:\s*(-?\d+|auto)/g)].map((match) => match[1]));
  assert.ok(
    laterSummaryZIndexes.every((value) => value !== "auto" && Number(value) >= summaryZIndex),
    "mobile and full-screen overrides must not demote Beary below the leaderboard",
  );
  assert.match(
    styles,
    /:fullscreen \.school-summary\s*\{[^}]*overflow:\s*visible/,
    "full-screen mode should explicitly preserve Beary's visible overflow",
  );
});

test("vertical lane reordering supports a projector motion override and non-WAAPI fallback", async () => {
  const [board, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(board, /captureRowPositions/);
  assert.match(board, /useLayoutEffect\(\(\) =>/);
  assert.match(board, /getBoundingClientRect\(\)/);
  assert.match(board, /motionEnabled/);
  assert.match(board, /motionEnabled \? "motion-on" : "motion-off"/);
  assert.match(board, /aria-pressed=\{motionEnabled\}/);
  assert.match(board, /typeof node\.animate === "function"/);
  assert.match(
    board,
    /node\.animate\([\s\S]*translate\(\$\{deltaX\}px, \$\{deltaY\}px\)[\s\S]*duration: 850/,
  );
  assert.match(board, /requestAnimationFrame/);
  assert.match(board, /node\.style\.(?:transition|setProperty\(\s*"transition")/);
  assert.match(board, /node\.style\.transform/);
  assert.match(board, /left\.id - right\.id/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.board-shell\.motion-on[\s\S]*animation:[^;]+!important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.board-shell\.motion-on \.leaderboard-lane\.is-new-star[\s\S]*animation:[^;]+!important/,
  );
  assert.match(styles, /:fullscreen \.projector-stage \.scoreboard\s*\{[\s\S]*overflow:\s*auto/);
  assert.match(styles, /\.board-shell\.motion-off \.star-tower__confetti[\s\S]*display:\s*none !important/);
  assert.match(styles, /\.board-shell\.motion-off \.leaderboard-lane\.is-new-star[\s\S]*outline:/);
});

test("the school total advances a centered, topmost, growing and chomping Beary in a magical filling sidebar", async () => {
  const [board, bearcat, bearyStages, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupStarBearcat.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/beary-stages.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(board, /<GroupStarBearcat/);
  assert.match(board, /<GroupStarBearcat[\s\S]*progressTotal=\{bearyProgressTotal\(payload\)\}/);
  assert.match(board, /<GroupStarBearcat[\s\S]*todayTotal=\{payload\.schoolTotalToday\}/);
  assert.match(board, /<GroupStarBearcat[\s\S]*thresholds=\{payload\.bearyThresholds\}/);
  assert.match(board, /<GroupStarBearcat[\s\S]*presentation=\{bearyAnimation\}/);
  assert.match(board, /<GroupStarBearcat[\s\S]*motionEnabled=\{motionEnabled\}/);
  assert.match(board, /onFeedAnimationEnd=\{\(phaseToken\) => dispatchBearyAnimation/);
  assert.match(board, /onFanfareAnimationEnd=\{\(phaseToken\) => dispatchBearyAnimation/);
  assert.match(board, /onSwoleActionAnimationEnd=\{\(phaseToken\) => dispatchBearyAnimation/);
  assert.doesNotMatch(board, /GroupStarBucket/);

  const summaryStart = board.indexOf('<aside className="school-summary"');
  const summaryEnd = board.indexOf("</aside>", summaryStart);
  assert.ok(summaryStart >= 0 && summaryEnd > summaryStart);
  const summarySource = board.slice(summaryStart, summaryEnd);
  assert.match(summarySource, /<strong>\{payload\.schoolTotalToday\}<\/strong>/);
  assert.match(summarySource, /<strong>Feed Beary!<\/strong>/);
  assert.match(summarySource, /className="school-summary__magic-fill"/);
  assert.match(summarySource, /role="progressbar"/);
  assert.match(summarySource, /aria-valuemin=\{0\}/);
  assert.match(summarySource, /aria-valuemax=\{sidebarProgress\.goal\}/);
  assert.match(summarySource, /aria-valuenow=\{sidebarProgress\.value\}/);
  assert.ok(
    summarySource.indexOf("school-summary__total") < summarySource.indexOf("<GroupStarBearcat"),
    "the exact star total and Feed Beary heading should appear above the mascot",
  );

  assert.match(bearcat, /const safeProgressTotal = Math\.max\(0, Math\.floor\(progressTotal\)\)/);
  assert.match(bearcat, /const safeTodayTotal = Math\.max\(0, Math\.floor\(todayTotal\)\)/);
  assert.match(bearcat, /const shownStage = presentation\.shownStage/);
  assert.match(bearcat, /const incomingStage = presentation\.incomingStage/);
  assert.match(bearcat, /const progress = bearyStageProgressFor\(shownStage, visualTotal, thresholds\)/);
  assert.match(bearcat, /const stageLabel = BEARY_STAGE_LABELS\[shownStage\]/);
  assert.match(bearcat, /const visual = bearyStageVisual\(stage, swoleBearyName\)/);
  assert.match(bearcat, /visual\.growthStart \+ \(visual\.growthEnd - visual\.growthStart\) \* progress\.fillRatio/);
  assert.match(bearcat, /--bearcat-figure-growth/);
  assert.match(bearcat, /--bearcat-mouth-x/);
  assert.match(bearcat, /--bearcat-mouth-y/);
  assert.match(bearcat, /group-star-bearcat--\$\{shownStage\}/);
  assert.match(bearcat, /data-beary-stage=\{shownStage\}/);
  assert.match(bearcat, /data-beary-phase=\{presentation\.phase\}/);
  assert.match(bearcat, /const visibleDrops = presentation\.phase === "feeding" \? presentation\.feedCount : 0/);
  assert.match(bearcat, /Array\.from\(\{ length: visibleDrops \}/);
  assert.match(bearcat, /key=\{`\$\{presentation\.phaseToken\}-\$\{index\}`\}/);
  assert.match(bearcat, /key=\{`\$\{variant\}-\$\{stage\}-\$\{swoleBearyName\}-\$\{phaseToken\}`\}/);
  assert.match(bearcat, /import Image from "next\/image"/);
  assert.match(bearcat, /closed: \{ src: `\/beary-\$\{stage\}-closed\.png`/);
  assert.match(bearcat, /open: \{ src: `\/beary-\$\{stage\}-open\.png`/);
  assert.match(bearcat, /src=\{frames\.closed\.src\}/);
  assert.match(bearcat, /src=\{frames\.open\.src\}/);
  assert.match(bearcat, /group-star-bearcat__frame--closed/);
  assert.match(bearcat, /group-star-bearcat__frame--open/);
  assert.doesNotMatch(bearcat, /group-star-bearcat__meter|role="progressbar"/);
  assert.match(board, /function bearySidebarProgress\(/);
  assert.match(board, /const shownTotal = presentation\.phase === "feeding"[\s\S]*presentation\.completedTotal/);
  assert.match(board, /const progress = bearyStageProgressFor\([\s\S]*presentation\.shownStage,[\s\S]*shownTotal/);
  assert.match(board, /"--beary-sidebar-fill": sidebarProgress\.fillRatio/);
  assert.doesNotMatch(
    bearcat,
    /swole-screen-scene__title|Swole Beary unlocked!/i,
    "the full-screen Swole scene should not display an unlock title",
  );
  assert.doesNotMatch(
    bearcat,
    /className="beary-stage-fanfare"[\s\S]{0,650}<strong>/,
    "stage fanfare may keep its art but must not print a Beary stage name",
  );

  assert.match(
    styles,
    /\.group-star-bearcat\s*\{[^}]*grid-template:\s*"stage" 280px \/ minmax\(0, 1fr\);[^}]*width:\s*100%;[^}]*align-items:\s*end;[^}]*justify-items:\s*stretch;[^}]*margin-top:\s*auto;/,
    "the mascot root should use one full-width centered stage at every viewport size",
  );
  assert.match(
    styles,
    /\.group-star-bearcat__stage\s*\{[^}]*width:\s*100%;[^}]*height:\s*280px;/,
  );
  assert.match(
    styles,
    /\.group-star-bearcat__figure\s*\{[^}]*bottom:\s*0;[^}]*left:\s*calc\(50% \+ var\(--bearcat-figure-x, 0px\)\);[^}]*translateX\(-50%\) scale\(var\(--bearcat-figure-growth\)\)[^}]*transform-origin:\s*50% 100%/,
    "Beary should stay bottom-anchored around the horizontal centerline",
  );
  const stageOffsets = [...bearyStages.matchAll(/sceneOffsetX:\s*(-?\d+(?:\.\d+)?)/g)];
  assert.equal(stageOffsets.length, 6, "every Beary stage should declare its registration offset");
  assert.ok(
    stageOffsets.some(([, offset]) => Number(offset) !== 0)
      && stageOffsets.every(([, offset]) => Math.abs(Number(offset)) <= 12),
    "artwork-specific registration should correct small transparent-margin drift",
  );
  assert.match(
    styles,
    /@media \(max-width: 520px\)\s*\{\s*\.group-star-bearcat\s*\{[^}]*justify-self:\s*center;/,
    "the narrow layout should center the whole mascot frame",
  );
  assert.doesNotMatch(
    styles,
    /:fullscreen \.group-star-bearcat\s*\{/,
    "full-screen mode must not reintroduce a narrower or offset mascot root",
  );
  assert.match(
    styles,
    /\.group-star-bearcat__mascot\s*\{[^}]*z-index:\s*20;/,
    "the local mascot artwork should sit above its stars, sparkles, and fanfare",
  );
  assert.match(
    styles,
    /\.swole-screen-scene__figure\s*\{[^}]*z-index:\s*10;/,
    "the full-screen Swole artwork should sit above the scene effects and flying stars",
  );
  assert.match(
    styles,
    /\.school-summary__magic-fill\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*overflow:\s*hidden;[^}]*border-radius:\s*inherit/,
  );
  assert.match(
    styles,
    /\.school-summary__magic-fill > span\s*\{[^}]*bottom:\s*0;[^}]*height:\s*calc\(var\(--beary-sidebar-fill\) \* 100%\)[^}]*linear-gradient\(\s*180deg,[^}]*transition:\s*height/,
  );
  assert.match(styles, /@keyframes bearySidebarWave/);
  assert.match(styles, /@keyframes bearySidebarSparkle/);
  assert.doesNotMatch(styles, /\.group-star-bearcat__meter/);
  assert.doesNotMatch(
    styles,
    /\.swole-screen-scene__title\b|\.beary-stage-fanfare\s*>\s*strong\b/,
    "removed public stage titles should not return with the meter",
  );
  assert.match(styles, /\.group-star-bearcat__drops i\s*\{[\s\S]*animation:\s*bearcatStarFeed/);
  assert.match(styles, /\.group-star-bearcat\.is-feeding \.group-star-bearcat__figure--shown \.group-star-bearcat__art\s*\{[\s\S]*animation:\s*bearcatNibble/);
  assert.match(
    styles,
    /\.group-star-bearcat\.is-feeding \.group-star-bearcat__figure--shown \.group-star-bearcat__frame--open\s*\{[\s\S]*animation:\s*bearyJawChomp/,
  );
  assert.match(styles, /@keyframes bearcatStarFeed/);
  assert.match(styles, /@keyframes bearcatNibble/);
  const jawAnimation = styles.match(/@keyframes bearyJawChomp\s*\{([\s\S]*?)\n\}/);
  assert.ok(jawAnimation, "Beary should have a dedicated jaw-chomp animation");
  assert.match(jawAnimation[1], /24%, 34%[^{]*\{\s*opacity:\s*0/);
  assert.match(jawAnimation[1], /48%, 58%[^{]*\{\s*opacity:\s*0/);
  assert.match(jawAnimation[1], /73%, 83%[^{]*\{\s*opacity:\s*0/);
  assert.match(styles, /@keyframes bearcatSnackSparkle/);
  assert.match(
    styles,
    /\.board-shell\.motion-off \.group-star-bearcat__drops,[\s\S]*\.board-shell\.motion-off \.group-star-bearcat__sparkles[\s\S]*display:\s*none !important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.board-shell\.motion-on \.group-star-bearcat__drops i[\s\S]*animation:\s*bearcatStarFeed[^;]*!important/,
  );
  assert.match(
    styles,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.board-shell\.motion-on \.group-star-bearcat\.is-feeding \.group-star-bearcat__frame--open[\s\S]*animation:\s*bearyJawChomp[^;]*!important/,
  );
});

test("persisted D1 teacher-avatar choices render everywhere with an animal fallback", async () => {
  const [avatar, board, teacher] = await Promise.all([
    readFile(new URL("../app/ClassroomAvatar.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(avatar, /import Image from "next\/image"/);
  assert.match(avatar, /classroomAvatarUrl\(avatarId\)/);
  assert.match(avatar, /<Image[\s\S]*src=\{classroomAvatarUrl\(avatarId\)\}/);
  assert.match(avatar, /width=\{256\}[\s\S]*height=\{256\}/);
  assert.match(avatar, /loading="eager"/);
  assert.match(avatar, /<span className="classroom-avatar__emoji">\{mascot\}<\/span>/);

  const publicAvatarUses = [...board.matchAll(/<ClassroomAvatar\s+avatarId=\{classroom\.avatarId\}\s+mascot=\{classroom\.mascot\}\s*\/>/g)];
  assert.equal(publicAvatarUses.length, 2, "the leaderboard and lunch finale should both render teacher avatars");
  assert.match(
    teacher,
    /teacher-class-card__mascot[\s\S]*<ClassroomAvatar avatarId=\{classroom\.avatarId\} mascot=\{classroom\.mascot\} \/>/,
  );
  assert.match(
    teacher,
    /classroom-editor__preview[\s\S]*<ClassroomAvatar avatarId=\{avatarId\} mascot=\{classroom\.mascot\} \/>/,
  );
  assert.match(
    teacher,
    /teacher-celebration__mascots[\s\S]*celebration\.map\(\(classroom\) =>[\s\S]*<ClassroomAvatar avatarId=\{classroom\.avatarId\} mascot=\{classroom\.mascot\} \/>/,
  );
});

test("teacher portal can rename, remove, and change classroom avatars", async () => {
  const [teacher, styles, liveBridge] = await Promise.all([
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
  ]);

  assert.match(teacher, /function ClassroomEditorRow\(/);
  assert.doesNotMatch(teacher, /avatarOptions|class-avatar-popover|role="dialog"|aria-haspopup="dialog"/);
  assert.match(teacher, /const avatarInputRef = useRef<HTMLInputElement \| null>\(null\)/);
  assert.match(teacher, /onClick=\{\(\) => avatarInputRef\.current\?\.click\(\)\}/);
  assert.match(teacher, /className="classroom-editor__avatar-input"/);
  assert.match(teacher, /tabIndex=\{-1\}[\s\S]*aria-hidden="true"/);
  assert.match(
    teacher,
    /fetch\(`\/api\/classes\/\$\{classroom\.id\}`,[\s\S]*method: "PATCH"[\s\S]*JSON\.stringify\(update\)/,
  );
  assert.match(teacher, /onBlur=\{\(\) => void saveName\(\)\}/);
  assert.match(teacher, /result\.updatedClassIds \?\? \[classroom\.id\]/);
  assert.match(teacher, /announceLunchStarsChange\([\s\S]*"class-updated"/);
  assert.doesNotMatch(teacher, /Classroom pictures swapped\.|choosing it swaps their avatars/);
  assert.match(teacher, /prepareClassroomAvatar\(file\)/);
  assert.match(teacher, /fetch\(`\/api\/classes\/\$\{classroom\.id\}\/avatar`/);
  assert.match(teacher, /form\.set\("avatar", avatar, "classroom-avatar\.webp"\)/);
  assert.match(teacher, /accept="image\/png,image\/jpeg,image\/webp"/);
  assert.match(teacher, /Change"\} avatar for \$\{classroom\.name\}/);
  assert.match(teacher, /Click a classroom avatar to upload its replacement\./);
  assert.match(teacher, /Avatar changed\./);
  assert.match(liveBridge, /"class-updated"/);
  assert.match(teacher, /const \[isConfirmingDelete, setIsConfirmingDelete\] = useState\(false\)/);
  assert.match(teacher, /fetch\(`\/api\/classes\/\$\{classroom\.id\}`,[\s\S]*method: "DELETE"/);
  assert.match(teacher, /Past star records stay saved/);
  assert.match(teacher, /Keep classroom/);
  assert.match(teacher, /Yes, remove/);
  assert.match(teacher, /announceLunchStarsChange\([\s\S]*"class-deleted"/);
  assert.match(liveBridge, /"class-deleted"/);

  assert.match(
    styles,
    /\.classroom-editor\s*\{[^}]*min-height:\s*66px[^}]*grid-template-columns:\s*52px minmax\(0, 1fr\) auto/,
  );
  assert.match(styles, /\.classroom-editor__avatar-input\s*\{[^}]*display:\s*none/);
  assert.doesNotMatch(styles, /\.class-avatar-popover|\.class-avatar-upload|\.class-avatar-picker__picture/);
  assert.match(styles, /\.classroom-editor__delete-confirm\s*\{/);
});

test("teacher portal explains automatic rollover and safely confirms a manual reset", async () => {
  const [teacher, liveBridge, styles] = await Promise.all([
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(teacher, /window\.setInterval\(refreshWhenVisible, 15_000\)/);
  assert.match(teacher, /document\.visibilityState === "visible"/);
  assert.match(teacher, /Automatic at midnight Central/);
  assert.match(teacher, /Today automatically starts at zero at midnight Central Time\./);
  assert.match(teacher, /This week’s total stays available\./);
  assert.match(teacher, /const \[isConfirmingReset, setIsConfirmingReset\] = useState\(false\)/);
  assert.match(teacher, /className="today-reset__confirm"[\s\S]*aria-label="Confirm today’s star reset"/);
  assert.match(teacher, /onClick=\{\(\) => setIsConfirmingReset\(true\)\}/);
  assert.match(teacher, /Keep stars[\s\S]*<\/button>/);
  assert.match(teacher, /const resetCancelButton = useRef<HTMLButtonElement \| null>\(null\)/);
  assert.match(teacher, /if \(isConfirmingReset\) resetCancelButton\.current\?\.focus\(\)/);
  assert.match(
    teacher,
    /onClick=\{\(\) => setIsConfirmingReset\(false\)\}[\s\S]*ref=\{resetCancelButton\}[\s\S]*Keep stars/,
  );
  assert.match(
    teacher,
    /fetch\("\/api\/points\/reset-today", \{[\s\S]*method: "POST"[\s\S]*JSON\.stringify\(\{ expectedTotal, lunchGroupId: activeLunchGroupId \}\)/,
  );
  assert.match(teacher, /setSelectedIds\(new Set\(\)\)/);
  assert.match(teacher, /setCelebration\(\[\]\)/);
  assert.match(teacher, /setLastAwardBatchId\(null\)/);
  assert.match(teacher, /announceLunchStarsChange\("points-reset"\)/);
  assert.match(teacher, /announceLunchStarsChange\("points-reset"\)[\s\S]*await loadDashboard\(\)/);
  assert.match(liveBridge, /"points-reset"/);
  assert.match(styles, /\.today-reset\s*\{/);
  assert.match(styles, /\.today-reset__confirm\s*\{/);
  assert.match(teacher, /const \[isConfirmingAllReset, setIsConfirmingAllReset\] = useState\(false\)/);
  assert.match(teacher, /className="today-reset all-stars-reset"/);
  assert.match(teacher, /aria-label="Confirm all-star reset"/);
  assert.match(teacher, /Reset every recorded star and return Beary to Baby Beary\?/);
  assert.match(teacher, /Classroom setup and Beary’s goals stay saved\./);
  assert.match(
    teacher,
    /fetch\("\/api\/points\/reset-all", \{[\s\S]*method: "POST"[\s\S]*JSON\.stringify\(\{ confirmation: "RESET ALL STARS" \}\)/,
  );
  assert.match(teacher, /const resetAllCancelButton = useRef<HTMLButtonElement \| null>\(null\)/);
  assert.match(teacher, /if \(isConfirmingAllReset\) resetAllCancelButton\.current\?\.focus\(\)/);
  assert.match(teacher, /All stars were reset\. Beary is back to Baby Beary\./);
  assert.match(teacher, /setIsConfirmingAllReset\(false\)[\s\S]*announceLunchStarsChange\("points-reset"\)[\s\S]*await loadDashboard\(\)/);
  assert.match(styles, /\.all-stars-reset\s*\{/);
});

test("teacher can cue an accessible full-screen tied-winner lunch finale", async () => {
  const [teacher, board, liveBridge, types, styles] = await Promise.all([
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-types.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.doesNotMatch(
    teacher,
    /Fast lunchtime scoring|Who earned a star\?|Tap one or more classroom friends|Pick a classroom above|Tap one or more teachers to choose them|One star each for/,
  );
  assert.match(teacher, /className="end-lunch-button"/);
  assert.match(teacher, /const \[isConfirmingEndLunch, setIsConfirmingEndLunch\] = useState\(false\)/);
  assert.match(teacher, /className="award-dock__confirm"[\s\S]*aria-label="Confirm End Lunch"/);
  assert.match(teacher, /Ready to end lunch\?/);
  assert.match(teacher, /onClick=\{\(\) => setIsConfirmingEndLunch\(true\)\}/);
  assert.match(teacher, /className="end-lunch-cancel-button"/);
  assert.match(teacher, /onClick=\{\(\) => setIsConfirmingEndLunch\(false\)\}[\s\S]*ref=\{endLunchCancelButton\}[\s\S]*Not yet/);
  assert.doesNotMatch(teacher, /step-badge|panel-heading|Clear picks/);
  assert.doesNotMatch(teacher, /is now on the kid board/);
  assert.match(teacher, /className="award-dock__picks"/);
  assert.doesNotMatch(teacher, /className="award-dock__selection"/);
  assert.match(teacher, /aria-label=\{`\$\{classroom\.name\} selected`\}/);
  assert.doesNotMatch(teacher, /award-dock__picks[\s\S]{0,700}<b>\{classroom\.name\}<\/b>/);
  assert.match(styles, /\.award-dock__picks > span\s*\{[^}]*flex:\s*0 0 48px/);
  const selectedAt = teacher.indexOf('className="award-dock__picks"');
  const giveStarAt = teacher.indexOf('className="award-button"', selectedAt);
  assert.ok(selectedAt >= 0 && giveStarAt > selectedAt, "selected classroom avatars should appear above Give star");
  const awardDockStart = teacher.indexOf('<div className="award-dock">');
  const utilityActionsStart = teacher.indexOf('<div className="award-panel__utility-actions">');
  const endLunchButton = teacher.indexOf('className="end-lunch-button"', awardDockStart);
  assert.ok(
    awardDockStart >= 0 && endLunchButton > awardDockStart && endLunchButton < utilityActionsStart,
    "End Lunch should stay in the pinned Give Star dock",
  );
  assert.match(
    teacher,
    /disabled=\{[\s\S]*todayTotal === 0[\s\S]*isEndingLunch[\s\S]*activeLunchGroupId !== kidBoardLunchGroupId/,
  );
  assert.match(teacher, /Show \$\{activeLunchGroup\.name\} on kid board first/);
  assert.match(
    teacher,
    /fetch\("\/api\/lunch\/end", \{[\s\S]*method: "POST"[\s\S]*JSON\.stringify\(\{ lunchGroupId: activeLunchGroupId \}\)/,
  );
  assert.match(teacher, /announceLunchStarsChange\("lunch-ended", winnerIds\)/);
  assert.match(liveBridge, /"lunch-ended"/);
  assert.match(types, /lunchCeremony:[\s\S]*winnerClassIds: number\[\][\s\S]*\} \| null/);

  assert.match(board, /function LunchEndCeremony\(/);
  assert.match(board, /Who Are Today&apos;s Lunch Stars\?/);
  assert.match(board, /ceremony\.winners\.map\(\(classroom, index\) =>/);
  assert.match(board, /<ClassroomAvatar avatarId=\{classroom\.avatarId\} mascot=\{classroom\.mascot\} \/>/);
  assert.match(board, /Give Them a Round of A-PAWS/);
  assert.match(board, /aria-label="End Lunch celebration"/);
  assert.match(board, /className="lunch-end-ceremony__close"/);
  assert.match(board, /prefers-reduced-motion: reduce/);
  assert.match(board, /phase: showQuestion \? "question" : "winners"/);
  assert.match(board, /lunchCeremonyEffectiveRevealAt/);
  assert.match(board, /const questionDelay = lunchCeremonyQuestionDelay\(effectiveRevealAt, now\)/);
  assert.match(board, /lunchEndRevealTimer\.current = window\.setTimeout\([\s\S]*\}, questionDelay\)/);
  assert.match(board, /window\.setTimeout\([\s\S]*endsAt - now/);

  assert.match(styles, /\.lunch-end-ceremony\s*\{[\s\S]*position:\s*fixed[\s\S]*inset:\s*0[\s\S]*height:\s*100dvh/);
  assert.match(styles, /\.lunch-end-ceremony__question\s*\{[\s\S]*animation:\s*lunchEndQuestion 3s/);
  assert.match(styles, /\.award-dock__actions\s*\{/);
  assert.match(styles, /\.award-dock__confirm\s*\{/);
  assert.match(styles, /\.end-lunch-cancel-button,\s*\.end-lunch-confirm-button\s*\{[^}]*display:\s*inline-flex/);
  assert.match(styles, /\.award-panel__utility-actions\s*\{/);
  assert.match(styles, /\.lunch-end-ceremony\s*\{[\s\S]*color-mix\(in srgb, var\(--palette-white\) 78%, transparent\)[\s\S]*backdrop-filter:\s*blur\(5px\)/);
  assert.match(styles, /@keyframes lunchEndWinnerZoom/);
  assert.match(styles, /@keyframes lunchEndWinnerCheer/);
  assert.match(styles, /@keyframes lunchEndAPawsFade/);
  assert.match(styles, /\.lunch-end-ceremony\.motion-off[\s\S]*opacity:\s*1/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.lunch-end-ceremony__winner/);
});

test("teacher classroom setup adds a compact editable row in the selected group", async () => {
  const [teacher, liveBridge, visuals, styles] = await Promise.all([
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/classroom-visuals.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(visuals, /export const MAX_CLASSROOMS_PER_GROUP = 12/);
  assert.match(visuals, /export const CLASSROOM_VISUAL_PRESETS = \[/);
  assert.match(teacher, /classes\.length >= MAX_CLASSROOMS_PER_GROUP/);
  assert.match(teacher, /CLASSROOM_VISUAL_PRESETS\.filter\([\s\S]*!usedMascots\.has/);
  assert.match(teacher, /function AddClassroomButton\(/);
  assert.match(teacher, /function nextClassroomName\(/);
  assert.match(teacher, /fetch\("\/api\/classes", \{[\s\S]*method: "POST"/);
  assert.match(
    teacher,
    /body: JSON\.stringify\(\{ name, mascot: selectedMascot, lunchGroupId \}\)/,
  );
  assert.match(teacher, /announceLunchStarsChange\("class-added"/);
  assert.match(teacher, /className="add-classroom-action"/);
  assert.match(teacher, /Add classroom/);
  assert.match(teacher, /<small>\{activeLunchGroup\.name\} · \{classes\.length\} ready<\/small>/);
  assert.match(teacher, /<AddClassroomButton[\s\S]*classes=\{classes\}/);
  assert.match(liveBridge, /"class-added"/);
  assert.match(styles, /\.add-classroom-action \{/);
  assert.doesNotMatch(styles, /\.mascot-picker \{/);
  const totalAt = teacher.lastIndexOf('className="today-mini-total"');
  const allStarsAt = teacher.indexOf('className="today-reset all-stars-reset"');
  assert.ok(totalAt > allStarsAt, "Together Today should sit at the bottom of the teacher page");
  assert.doesNotMatch(teacher, /Just happened|className="activity-panel"|fetch\("\/api\/activity"/);
});

test("teacher page uses the same app-wide password gate", async () => {
  const response = await render("/teacher");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Teacher corner · Lunch Stars<\/title>/i);
  assert.match(html, /Lunch Stars is ready!/i);
  assert.match(html, /School password/i);
  assert.doesNotMatch(html, /teacher-dashboard|APP_PASSWORD|TEACHER_PIN|SESSION_SECRET|LD2026/i);
});

test("projector Teacher control uses a full document navigation", async () => {
  const board = await readFile(
    new URL("../app/LunchStarsBoard.tsx", import.meta.url),
    "utf8",
  );

  assert.doesNotMatch(board, /import Link from "next\/link"/);
  assert.match(board, /<a className="teacher-link" href="\/teacher">[\s\S]*Teacher[\s\S]*<\/a>/);
});

test("deployment config and migrations keep data durable and protected", async () => {
  const [wrangler, migration, authMigration, activityRoute, authSource, undoSource] = await Promise.all([
    readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0000_yielding_the_order.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0001_dizzy_baron_zemo.sql", import.meta.url), "utf8"),
    readFile(new URL("../app/api/activity/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/auth.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
  ]);

  assert.match(wrangler, /"binding": "DB"/);
  assert.match(wrangler, /"workers_dev": true/);
  assert.match(migration, /CREATE TABLE `point_events`/);
  assert.match(migration, /CREATE TABLE `point_batches`/);
  assert.match(migration, /Sunny Bunnies/);
  assert.match(authMigration, /CREATE TABLE `login_attempts`/);
  assert.match(activityRoute, /requireTeacher\(request\)/);
  assert.match(authSource, /MAX_LOGIN_FAILURES = 5/);
  assert.match(authSource, /Too many tries/);
  assert.match(undoSource, /WHERE id = \?/);
  assert.match(undoSource, /10 \* 60 \* 1000/);
});
