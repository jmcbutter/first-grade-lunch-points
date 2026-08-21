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

test("server-renders the projector-first vertical Lunch Stars leaderboard", async () => {
  const response = await render("/");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Lunch Stars<\/title>/i);
  assert.match(html, /Find your classroom!/i);
  assert.match(html, /Watch each new star fall/i);
  assert.match(html, /Calm voice/i);
  assert.match(html, /Clean table/i);
  assert.match(html, /Helping hands/i);
  assert.match(html, /Feed Beary!/i);
  assert.match(html, /Watch Beary grow/i);
  assert.match(html, /Progress from Baby Beary to Toddler Beary/i);
  assert.match(html, /projector-stage/i);
  assert.match(html, /projector-stage__main/i);
  assert.match(html, /scoreboard-toolbar/i);
  assert.match(html, /scoreboard-intro/i);
  assert.match(html, /school-summary/i);
  assert.match(html, /school-summary__title/i);
  assert.match(html, /vertical-leaderboard/i);
  assert.match(html, /leaderboard-lane/i);
  assert.match(html, /star-tower/i);
  assert.match(html, /group-star-bearcat/i);
  assert.match(html, /beary-baby-closed\.png/i);
  assert.match(html, /beary-baby-open\.png/i);
  assert.match(html, /data-beary-stage="baby"/i);
  assert.match(html, /Baby Beary has eaten 0 stars today/i);
  assert.match(html, /school-summary__total[\s\S]*?<strong>0<\/strong>[\s\S]*?stars today/i);
  assert.match(html, /Sunny Bunnies/i);
  assert.match(html, /Teacher/i);
  assert.doesNotMatch(
    html,
    /celebration-banner|kid-award-scene|star-trail|star-track|star-tower__line|star-tower__floor|group-star-bucket/i,
  );
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Building your site/i);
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
  const [board, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(
    board,
    /<section className="projector-stage"[\s\S]*<div className="projector-stage__main">[\s\S]*<div className="scoreboard-toolbar">/,
  );
  assert.match(
    board,
    /<div className="scoreboard-toolbar">[\s\S]*<\/div>\s*<div className="scoreboard-kind-row"[\s\S]*<section className="scoreboard"/,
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
    /\.scoreboard-kind-row\s*\{[\s\S]*display:\s*grid[\s\S]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)[\s\S]*width:\s*100%/,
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
    /:fullscreen \.projector-stage\s*\{[\s\S]*height:\s*calc\(100vh - 58px\)/,
  );
  assert.match(
    styles,
    /:fullscreen \.projector-stage \.scoreboard\s*\{[\s\S]*max-height:\s*none[\s\S]*overflow:\s*auto/,
  );
  assert.match(
    styles,
    /:fullscreen \.leaderboard-lane\s*\{[\s\S]*--tower-height:\s*clamp\(var\(--tower-min-height, 440px\), calc\(100vh - \d+px\), 790px\)/,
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

test("the school total advances a bottom-anchored, growing and chomping Beary", async () => {
  const [board, bearcat, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupStarBearcat.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(board, /<GroupStarBearcat/);
  assert.match(board, /<GroupStarBearcat[\s\S]*actualTotal=\{payload\.schoolTotalToday\}/);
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
  assert.ok(
    summarySource.indexOf("school-summary__total") < summarySource.indexOf("<GroupStarBearcat"),
    "the exact star total and Feed Beary heading should appear above the mascot",
  );

  assert.match(bearcat, /const safeTotal = Math\.max\(0, Math\.floor\(actualTotal\)\)/);
  assert.match(bearcat, /const shownStage = presentation\.shownStage/);
  assert.match(bearcat, /const incomingStage = presentation\.incomingStage/);
  assert.match(bearcat, /const progress = bearyStageProgressFor\(shownStage, visualTotal, thresholds\)/);
  assert.match(bearcat, /const stageLabel = BEARY_STAGE_LABELS\[shownStage\]/);
  assert.match(bearcat, /const visual = BEARY_STAGE_VISUALS\[stage\]/);
  assert.match(bearcat, /visual\.growthStart \+ \(visual\.growthEnd - visual\.growthStart\) \* progress\.fillRatio/);
  assert.match(bearcat, /--bearcat-fill/);
  assert.match(bearcat, /--bearcat-figure-growth/);
  assert.match(bearcat, /--bearcat-mouth-x/);
  assert.match(bearcat, /--bearcat-mouth-y/);
  assert.match(bearcat, /group-star-bearcat--\$\{shownStage\}/);
  assert.match(bearcat, /data-beary-stage=\{shownStage\}/);
  assert.match(bearcat, /data-beary-phase=\{presentation\.phase\}/);
  assert.match(bearcat, /const visibleDrops = presentation\.phase === "feeding" \? presentation\.feedCount : 0/);
  assert.match(bearcat, /Array\.from\(\{ length: visibleDrops \}/);
  assert.match(bearcat, /key=\{`\$\{presentation\.phaseToken\}-\$\{index\}`\}/);
  assert.match(bearcat, /key=\{`\$\{variant\}-\$\{stage\}-\$\{phaseToken\}`\}/);
  assert.match(bearcat, /import Image from "next\/image"/);
  assert.match(bearcat, /src=\{`\/beary-\$\{stage\}-closed\.png`\}/);
  assert.match(bearcat, /src=\{`\/beary-\$\{stage\}-open\.png`\}/);
  assert.match(bearcat, /group-star-bearcat__frame--closed/);
  assert.match(bearcat, /group-star-bearcat__frame--open/);
  assert.match(bearcat, /group-star-bearcat__level/);
  assert.match(bearcat, /\{stageLabel\}/);
  assert.match(bearcat, /\$\{progress\.starsToNext\} ★ to \$\{nextStageLabel\}/);
  assert.match(bearcat, /role="progressbar"/);
  assert.match(bearcat, /aria-valuemin=\{shownStage === "swole" \? 0 : progress\.start\}/);
  assert.match(bearcat, /aria-valuenow=\{progressValue\}/);
  assert.match(bearcat, /aria-valuemax=\{progress\.goal\}/);
  assert.match(bearcat, /aria-valuetext=\{nextStageLabel \?/);

  assert.match(
    styles,
    /\.group-star-bearcat\s*\{[\s\S]*align-items:\s*end[\s\S]*margin-top:\s*auto/,
  );
  assert.match(
    styles,
    /\.group-star-bearcat__figure\s*\{[\s\S]*bottom:\s*0[\s\S]*scale\(var\(--bearcat-figure-growth\)\)[\s\S]*transform-origin:\s*50% 100%/,
  );
  assert.match(styles, /\.group-star-bearcat__fill\s*\{[\s\S]*scaleY\(var\(--bearcat-fill\)\)/);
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

test("persisted teacher-avatar choices render everywhere with an animal fallback", async () => {
  const [catalog, avatar, board, teacher] = await Promise.all([
    readFile(new URL("../app/classroom-avatars.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/ClassroomAvatar.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(catalog, /export const CLASSROOM_AVATAR_OPTIONS = \[/);
  assert.match(avatar, /import Image from "next\/image"/);
  for (let avatarNumber = 1; avatarNumber <= 6; avatarNumber += 1) {
    assert.match(
      catalog,
      new RegExp(`key: "teacher-${avatarNumber}"[\\s\\S]*?src: "/teacher-avatar-${avatarNumber}\\.png"`),
    );
  }
  assert.equal(
    [...catalog.matchAll(/src:\s*"\/teacher-avatar-\d+\.png"/g)].length,
    6,
    "the initial portrait library should expose all six generated teachers",
  );
  assert.match(avatar, /classroomAvatarOption\(avatarKey\)/);
  assert.match(avatar, /<Image[\s\S]*src=\{teacherAvatar\.src\}/);
  assert.match(avatar, /<span className="classroom-avatar__emoji">\{mascot\}<\/span>/);

  const publicAvatarUses = [...board.matchAll(/<ClassroomAvatar\s+avatarKey=\{classroom\.avatarKey\}\s+mascot=\{classroom\.mascot\}\s*\/>/g)];
  assert.equal(publicAvatarUses.length, 2, "Today and Journey boards should both render teacher avatars");
  assert.match(
    teacher,
    /teacher-class-card__mascot[\s\S]*<ClassroomAvatar avatarKey=\{classroom\.avatarKey\} mascot=\{classroom\.mascot\} \/>/,
  );
  assert.match(
    teacher,
    /activity-list__mascot[\s\S]*<ClassroomAvatar avatarKey=\{item\.avatarKey\} mascot=\{item\.mascot\} \/>/,
  );
});

test("teacher portal can rename classrooms and reassign or swap avatar pictures", async () => {
  const [teacher, styles, liveBridge] = await Promise.all([
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
  ]);

  assert.match(teacher, /function ClassroomEditorRow\(/);
  assert.match(teacher, /CLASSROOM_AVATAR_OPTIONS\.map\(\(option\) =>/);
  assert.match(teacher, /<fieldset className="class-avatar-picker">/);
  assert.match(teacher, /<legend>Classroom avatar<\/legend>/);
  assert.match(teacher, /type="radio"/);
  assert.match(teacher, /<ClassroomAvatar avatarKey=\{null\} mascot=\{classroom\.mascot\} \/>/);
  assert.match(teacher, /<small>Animal friend<\/small>/);
  assert.match(teacher, /item\.avatarKey === option\.key/);
  assert.match(teacher, /choosing it swaps their pictures/);
  assert.match(teacher, /<small>\{owner \? `With \$\{owner\.name\}` : option\.label\}<\/small>/);
  assert.match(
    teacher,
    /fetch\(`\/api\/classes\/\$\{classroom\.id\}`,[\s\S]*method: "PATCH"[\s\S]*JSON\.stringify\(\{ name: normalized, avatarKey \}\)/,
  );
  assert.match(teacher, /result\.updatedClassIds \?\? \[classroom\.id\]/);
  assert.match(teacher, /announceLunchStarsChange\([\s\S]*"class-updated"/);
  assert.match(teacher, /Saved — classroom pictures swapped\./);
  assert.match(teacher, /Picking a portrait that is already in use swaps the two classroom pictures\./);
  assert.match(liveBridge, /"class-updated"/);

  assert.match(
    styles,
    /\.class-avatar-picker > div\s*\{[\s\S]*grid-template-columns:\s*repeat\(7, minmax\(82px, 1fr\)\)/,
  );
  assert.match(
    styles,
    /@media \(max-width: 760px\)[\s\S]*\.class-avatar-picker > div\s*\{[\s\S]*grid-template-columns:\s*repeat\(3, minmax\(78px, 1fr\)\)/,
  );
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
  assert.match(teacher, /Week and month history stays available\./);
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
    /fetch\("\/api\/points\/reset-today", \{[\s\S]*method: "POST"[\s\S]*JSON\.stringify\(\{ expectedTotal \}\)/,
  );
  assert.match(teacher, /setSelectedIds\(new Set\(\)\)/);
  assert.match(teacher, /setCelebration\(\[\]\)/);
  assert.match(teacher, /setLastAwardBatchId\(null\)/);
  assert.match(teacher, /announceLunchStarsChange\("points-reset"\)/);
  assert.match(teacher, /announceLunchStarsChange\("points-reset"\)[\s\S]*await loadDashboard\(\)/);
  assert.match(liveBridge, /"points-reset"/);
  assert.match(styles, /\.today-reset\s*\{/);
  assert.match(styles, /\.today-reset__confirm\s*\{/);
});

test("teacher classroom setup is capped, picture-based, and announces live additions", async () => {
  const [teacher, liveBridge, visuals, styles] = await Promise.all([
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/classroom-visuals.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  assert.match(visuals, /export const MAX_CLASSROOMS = 12/);
  assert.match(visuals, /export const CLASSROOM_VISUAL_PRESETS = \[/);
  assert.match(teacher, /classes\.length >= MAX_CLASSROOMS/);
  assert.match(teacher, /CLASSROOM_VISUAL_PRESETS\.filter\([\s\S]*!usedMascots\.has/);
  assert.match(teacher, /fetch\("\/api\/classes", \{[\s\S]*method: "POST"/);
  assert.match(
    teacher,
    /body: JSON\.stringify\(\{ name: normalized, mascot: selectedMascot \}\)/,
  );
  assert.match(teacher, /announceLunchStarsChange\("class-added"/);
  assert.match(teacher, /Use a room or teacher name—no student names\./);
  assert.match(teacher, /Choose a picture friend/);
  assert.match(teacher, /\{classes\.length\} of \{MAX_CLASSROOMS\} ready/);
  assert.match(liveBridge, /"class-added"/);
  assert.match(styles, /\.add-classroom \{/);
  assert.match(styles, /\.mascot-picker \{/);
});

test("teacher page has a protected client gate", async () => {
  const response = await render("/teacher");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Teacher corner · Lunch Stars<\/title>/i);
  assert.match(html, /Opening the teacher corner/i);
  assert.doesNotMatch(html, /TEACHER_PIN|SESSION_SECRET|1234/);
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
