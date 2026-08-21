import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";
import ts from "typescript";

const thresholds = { toddler: 10, kid: 20, teen: 30, adult: 40, swole: 50 };
const stages = ["baby", "toddler", "kid", "teen", "adult", "swole"];
const swoleRuntimePoses = [
  "closed",
  "open",
  "power-up",
  "gulp",
  "windup",
  "punch",
  "throw",
  "victory",
];
const generatedSwoleActionPoses = new Set([
  "power-up",
  "gulp",
  "windup",
  "punch",
  "throw",
  "victory",
]);
const thresholdKeys = ["toddler", "kid", "teen", "adult", "swole"];

function rgbFromHex(value) {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  assert.ok(match, `${value} should be a six-digit hex color`);
  return match.slice(1).map((channel) => Number.parseInt(channel, 16));
}

function relativeLuminance(value) {
  const channels = rgbFromHex(value).map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)]
    .sort((left, right) => right - left);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function javascriptDataUrl(source) {
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
}

async function loadStageHelpers() {
  const [thresholdSource, stageSource] = await Promise.all([
    readFile(new URL("../app/beary-thresholds.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/beary-stages.ts", import.meta.url), "utf8"),
  ]);
  const thresholdUrl = javascriptDataUrl(thresholdSource);
  const linkedStageSource = stageSource.replaceAll(
    '"./beary-thresholds"',
    JSON.stringify(thresholdUrl),
  );
  const [thresholdModule, stageModule] = await Promise.all([
    import(thresholdUrl),
    import(javascriptDataUrl(linkedStageSource)),
  ]);
  return { ...thresholdModule, ...stageModule };
}

test("Beary uses the configured boundaries and a reset day starts with Baby Beary", async () => {
  const {
    BEARY_THRESHOLD_KEYS,
    DEFAULT_BEARY_THRESHOLDS,
    BEARY_STAGE_LABELS,
    bearyStageFor,
    bearyStageProgress,
    normalizeBearyThresholds,
    validBearyThresholds,
  } = await loadStageHelpers();
  assert.deepEqual(DEFAULT_BEARY_THRESHOLDS, thresholds);
  assert.deepEqual(BEARY_THRESHOLD_KEYS, thresholdKeys);
  assert.deepEqual(BEARY_STAGE_LABELS, {
    baby: "Baby Beary",
    toddler: "Toddler Beary",
    kid: "Kid Beary",
    teen: "Cool Teen Beary",
    adult: "Office Adult Beary",
    swole: "Swole Beary",
  });

  const boundaryCases = [
    [-5, "baby"],
    [0, "baby"],
    [9, "baby"],
    [10, "toddler"],
    [19, "toddler"],
    [20, "kid"],
    [29, "kid"],
    [30, "teen"],
    [39, "teen"],
    [40, "adult"],
    [49, "adult"],
    [50, "swole"],
    [400, "swole"],
  ];
  for (const [total, expected] of boundaryCases) {
    assert.equal(bearyStageFor(total, thresholds), expected, `${total} stars`);
  }
  assert.equal(bearyStageFor(19.99, thresholds), "toddler", "fractional totals are floored");

  assert.deepEqual(bearyStageProgress(0, thresholds), {
    stage: "baby",
    start: 0,
    goal: 10,
    fillRatio: 0,
    nextStage: "toddler",
    starsToNext: 10,
  });
  assert.deepEqual(bearyStageProgress(25, thresholds), {
    stage: "kid",
    start: 20,
    goal: 30,
    fillRatio: 0.5,
    nextStage: "teen",
    starsToNext: 5,
  });
  assert.deepEqual(bearyStageProgress(50, thresholds), {
    stage: "swole",
    start: 50,
    goal: 50,
    fillRatio: 1,
    nextStage: null,
    starsToNext: 0,
  });

  assert.equal(validBearyThresholds(thresholds), true);
  assert.equal(validBearyThresholds({ ...thresholds, teen: 20 }), false);
  assert.deepEqual(
    normalizeBearyThresholds({ toddler: 8, kid: 16, teen: 16, adult: 32, swole: 40 }),
    thresholds,
    "a malformed public payload falls back to safe defaults",
  );
});

test("every Beary stage has transparent resting and chomping PNG artwork", async () => {
  for (const stage of stages) {
    for (const pose of ["closed", "open"]) {
      const imageUrl = new URL(`../public/beary-${stage}-${pose}.png`, import.meta.url);
      const [contents, details] = await Promise.all([
        readFile(imageUrl),
        stat(imageUrl),
      ]);
      const [metadata, pixels] = await Promise.all([
        sharp(contents).metadata(),
        sharp(contents).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
      ]);
      assert.ok(details.size > 10_000, `${stage} ${pose} should be real artwork`);
      assert.deepEqual(
        [...contents.subarray(0, 8)],
        [137, 80, 78, 71, 13, 10, 26, 10],
        `${stage} ${pose} should be a PNG`,
      );
      assert.equal(metadata.hasAlpha, true, `${stage} ${pose} should include an alpha channel`);
      assert.equal(pixels.info.channels, 4, `${stage} ${pose} should decode as RGBA`);
      const alphaAt = (x, y) => pixels.data[(y * pixels.info.width + x) * 4 + 3];
      for (const [x, y] of [
        [0, 0],
        [pixels.info.width - 1, 0],
        [0, pixels.info.height - 1],
        [pixels.info.width - 1, pixels.info.height - 1],
      ]) {
        assert.ok(
          alphaAt(x, y) <= 1,
          `${stage} ${pose} should have a transparent corner, not a baked checkerboard`,
        );
      }
    }
  }
});

test("all eight Swole runtime sprites use transparent normalized WebP canvases", async () => {
  const canvases = new Set();

  for (const pose of swoleRuntimePoses) {
    const imageUrl = new URL(
      `../public/beary-swole-sprite-${pose}.webp`,
      import.meta.url,
    );
    const [contents, details] = await Promise.all([
      readFile(imageUrl),
      stat(imageUrl),
    ]);
    const [metadata, pixels] = await Promise.all([
      sharp(contents).metadata(),
      sharp(contents).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    ]);

    assert.ok(details.size > 10_000, `${pose} should be real artwork`);
    assert.equal(contents.subarray(0, 4).toString("ascii"), "RIFF", `${pose} should use a RIFF container`);
    assert.equal(contents.subarray(8, 12).toString("ascii"), "WEBP", `${pose} should be a WebP`);
    assert.equal(metadata.format, "webp", `${pose} should decode as WebP`);
    assert.equal(metadata.hasAlpha, true, `${pose} should include transparency`);
    assert.equal(pixels.info.channels, 4, `${pose} should decode as RGBA`);
    assert.equal(pixels.info.width, 1536, `${pose} should use the normalized width`);
    assert.equal(pixels.info.height, 1536, `${pose} should use the normalized height`);
    canvases.add(`${pixels.info.width}x${pixels.info.height}`);

    const alphaAt = (x, y) => pixels.data[(y * pixels.info.width + x) * 4 + 3];
    for (const [x, y] of [
      [0, 0],
      [pixels.info.width - 1, 0],
      [0, pixels.info.height - 1],
      [pixels.info.width - 1, pixels.info.height - 1],
    ]) {
      assert.ok(alphaAt(x, y) <= 1, `${pose} should have transparent corners`);
    }

    let minX = pixels.info.width;
    let minY = pixels.info.height;
    let maxX = -1;
    let maxY = -1;
    let visiblePixels = 0;
    for (let y = 0; y < pixels.info.height; y += 1) {
      for (let x = 0; x < pixels.info.width; x += 1) {
        if (alphaAt(x, y) > 8) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
          visiblePixels += 1;
        }
      }
    }

    assert.ok(visiblePixels > 100_000, `${pose} should contain substantial visible artwork`);
    if (generatedSwoleActionPoses.has(pose)) {
      assert.ok(minX >= 48, `${pose} should leave transparent room on the left`);
      assert.ok(minY >= 48, `${pose} should leave transparent room above`);
      assert.ok(maxX <= pixels.info.width - 49, `${pose} should leave transparent room on the right`);
      assert.ok(maxY <= pixels.info.height - 49, `${pose} should leave transparent room below`);
    }
  }

  assert.deepEqual([...canvases], ["1536x1536"]);
});

test("Beary goals persist in one guarded settings row with safe defaults", async () => {
  const [schema, originalMigration, teenMigration, database, service] = await Promise.all([
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0003_nostalgic_karen_page.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0004_motionless_carlie_cooper.sql", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/database.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
  ]);
  const migrations = `${originalMigration}\n${teenMigration}`;

  assert.match(schema, /export const bearySettings = sqliteTable\(\s*"beary_settings"/);
  assert.match(schema, /id: integer\("id"\)\.primaryKey\(\)/);
  assert.match(schema, /toddler: integer\("toddler"\)\.notNull\(\)\.default\(10\)/);
  assert.match(schema, /kid: integer\("kid"\)\.notNull\(\)\.default\(20\)/);
  assert.match(schema, /teen: integer\("teen_threshold"\)\.notNull\(\)\.default\(30\)/);
  assert.match(schema, /adult: integer\("adult"\)\.notNull\(\)\.default\(40\)/);
  assert.match(schema, /swole: integer\("swole"\)\.notNull\(\)\.default\(50\)/);
  assert.match(schema, /beary_settings_singleton_check[\s\S]*table\.id\} = 1/);
  assert.match(
    schema,
    /beary_settings_thresholds_check[\s\S]*toddler\} BETWEEN 1 AND 999[\s\S]*toddler\} < \$\{table\.kid\}[\s\S]*kid\} < \$\{table\.teen\}[\s\S]*teen\} < \$\{table\.adult\}[\s\S]*adult\} < \$\{table\.swole\}/,
  );

  assert.match(originalMigration, /CREATE TABLE `beary_settings`/);
  assert.match(migrations, /beary_settings_singleton_check[\s\S]*["`]id["`] = 1/);
  assert.match(teenMigration, /`teen_threshold` integer DEFAULT 30 NOT NULL/);
  assert.match(teenMigration, /beary_settings_thresholds_check[\s\S]*["`]teen_threshold["`] BETWEEN 1 AND 999/);
  assert.match(
    originalMigration,
    /INSERT OR IGNORE INTO `beary_settings`[^;]*VALUES \(1, 10, 20, 30, 40\)/,
  );
  assert.match(teenMigration, /WHEN "toddler" = 10 AND "kid" = 20 AND "adult" = 30 AND "swole" = 40 THEN 30/);
  assert.match(teenMigration, /ALTER TABLE `__new_beary_settings` RENAME TO `beary_settings`/);

  assert.match(database, /CREATE TABLE IF NOT EXISTS beary_settings/);
  assert.match(
    database,
    /name IN \('classes', 'beary_settings', 'point_batches', 'point_events', 'login_attempts'\)/,
  );
  assert.match(
    database,
    /INSERT OR IGNORE INTO beary_settings[\s\S]*\(id, toddler, kid, teen_threshold, adult, swole\)[\s\S]*VALUES \(1, \?, \?, \?, \?, \?\)/,
  );
  assert.match(database, /PRAGMA table_info\(beary_settings\)/);
  assert.match(database, /const needsTeenThreshold =/);
  assert.match(database, /ALTER TABLE beary_settings ADD COLUMN teen_threshold INTEGER/);
  assert.match(database, /UPDATE beary_settings[\s\S]*teen_threshold = CASE/);
  for (const key of thresholdKeys) {
    assert.match(database, new RegExp(`DEFAULT_BEARY_THRESHOLDS\\.${key}`));
  }

  assert.match(service, /function thresholdsFromRow\(row: BearySettingsRow \| null\)/);
  assert.match(service, /if \(!row\) return \{ \.\.\.DEFAULT_BEARY_THRESHOLDS \}/);
  assert.match(
    service,
    /!valuesAreValid[\s\S]*thresholds\.toddler >= thresholds\.kid[\s\S]*thresholds\.kid >= thresholds\.teen[\s\S]*thresholds\.teen >= thresholds\.adult[\s\S]*thresholds\.adult >= thresholds\.swole[\s\S]*return \{ \.\.\.DEFAULT_BEARY_THRESHOLDS \}/,
  );
});

test("the Beary settings endpoint is teacher-only and validates the exact increasing goals", async () => {
  const [route, service] = await Promise.all([
    readFile(new URL("../app/api/settings/beary/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /export async function PATCH\(request: Request\)/);
  assert.match(route, /await requireTeacher\(request\)/);
  assert.match(route, /const body = await readJsonObject\(request\)/);
  assert.match(
    route,
    /updateBearyThresholds\(normalizedBearyThresholds\(body\)\)/,
  );

  const validationStart = service.indexOf("export function normalizedBearyThresholds");
  const validationEnd = service.indexOf("export async function updateBearyThresholds", validationStart);
  assert.ok(validationStart >= 0 && validationEnd > validationStart);
  const validation = service.slice(validationStart, validationEnd);
  assert.match(validation, /bodyKeys\.length !== BEARY_THRESHOLD_KEYS\.length/);
  assert.match(validation, /!BEARY_THRESHOLD_KEYS\.includes/);
  assert.match(validation, /!Object\.prototype\.hasOwnProperty\.call\(body, key\)/);
  assert.match(validation, /!Number\.isSafeInteger\(thresholds\[key\]\)/);
  assert.match(validation, /Number\(thresholds\[key\]\) < 1/);
  assert.match(validation, /Number\(thresholds\[key\]\) > 999/);
  assert.match(
    validation,
    /normalized\.toddler >= normalized\.kid[\s\S]*normalized\.kid >= normalized\.teen[\s\S]*normalized\.teen >= normalized\.adult[\s\S]*normalized\.adult >= normalized\.swole/,
  );
  assert.match(validation, /without extra settings/);
  assert.match(validation, /whole number from 1 to 999/);
  assert.match(validation, /increase from toddler to kid to teen to adult to swole/);

  const validationUrl = javascriptDataUrl(`
    const BEARY_THRESHOLD_KEYS = ["toddler", "kid", "teen", "adult", "swole"];
    class ApiError extends Error {
      constructor(status, message) {
        super(message);
        this.status = status;
      }
    }
    ${validation}
  `);
  const { normalizedBearyThresholds } = await import(validationUrl);
  assert.deepEqual(normalizedBearyThresholds(thresholds), thresholds);
  for (const invalid of [
    { toddler: 10, kid: 20, teen: 30, adult: 40 },
    { ...thresholds, surprise: 50 },
    { ...thresholds, toddler: 1.5 },
    { ...thresholds, toddler: 0 },
    { ...thresholds, swole: 1000 },
    { ...thresholds, teen: 20 },
    { toddler: 30, kid: 20, teen: 40, adult: 50, swole: 60 },
  ]) {
    assert.throws(
      () => normalizedBearyThresholds(invalid),
      (error) => error?.status === 400,
      JSON.stringify(invalid),
    );
  }

  const updateStart = service.indexOf("export async function updateBearyThresholds");
  const updateEnd = service.indexOf("export async function awardPoints", updateStart);
  const update = service.slice(updateStart, updateEnd);
  assert.match(update, /INSERT INTO beary_settings[\s\S]*\(id, toddler, kid, teen_threshold, adult, swole, updated_at\)/);
  assert.match(update, /VALUES \(1, \?, \?, \?, \?, \?, \?\)/);
  assert.match(update, /ON CONFLICT\(id\) DO UPDATE SET/);
  assert.match(update, /bearyThresholds: thresholdsFromRow\(row\)/);
  assert.match(update, /updatedAt: row\.updatedAt \?\? updatedAt/);
});

test("leaderboard, projector, and teacher portal carry saved Beary goals live", async () => {
  const [service, types, board, bearcat, teacher, live] = await Promise.all([
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-types.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/GroupStarBearcat.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-live.ts", import.meta.url), "utf8"),
  ]);

  assert.match(
    service,
    /SELECT toddler, kid, teen_threshold AS teen, adult, swole,[\s\S]*updated_at AS updatedAt[\s\S]*FROM beary_settings[\s\S]*WHERE id = 1/,
  );
  assert.match(service, /SELECT MAX\(updated_at\) AS changed_at FROM beary_settings/);
  assert.match(service, /bearyThresholds: thresholdsFromRow\(settingsRow\)/);
  assert.match(types, /export type LeaderboardPayload = \{[\s\S]*bearyThresholds: BearyThresholds/);

  assert.match(board, /bearyThresholds: normalizeBearyThresholds\(candidate\.bearyThresholds\)/);
  assert.match(board, /bearyThresholds: \{ \.\.\.DEFAULT_BEARY_THRESHOLDS \}/);
  assert.match(board, /<GroupStarBearcat[\s\S]*actualTotal=\{payload\.schoolTotalToday\}[\s\S]*thresholds=\{payload\.bearyThresholds\}/);
  assert.match(board, /<GroupStarBearcat[\s\S]*presentation=\{bearyAnimation\}/);
  assert.match(board, /new BroadcastChannel\(LUNCH_STARS_CHANNEL\)/);
  assert.match(board, /channel\?\.addEventListener\("message", refreshFromLiveEvent\)/);

  assert.match(bearcat, /const progress = bearyStageProgressFor\(shownStage, visualTotal, thresholds\)/);
  assert.match(bearcat, /data-beary-stage=\{shownStage\}/);
  assert.match(bearcat, /data-beary-incoming-stage=\{incomingStage \?\? undefined\}/);
  assert.match(bearcat, /src=\{`\/beary-\$\{stage\}-closed\.png`\}/);
  assert.match(bearcat, /src=\{`\/beary-\$\{stage\}-open\.png`\}/);
  assert.match(bearcat, /BEARY_STAGE_LABELS\[shownStage\]/);

  assert.match(live, /"beary-settings-updated"/);
  assert.match(teacher, /fetch\("\/api\/settings\/beary"/);
  assert.match(teacher, /method: "PATCH"/);
  assert.match(
    teacher,
    /const parsedDraft = \{[\s\S]*toddler: Number\(draft\.toddler\)[\s\S]*kid: Number\(draft\.kid\)[\s\S]*teen: Number\(draft\.teen\)[\s\S]*adult: Number\(draft\.adult\)[\s\S]*swole: Number\(draft\.swole\)[\s\S]*\}/,
  );
  assert.match(teacher, /body: JSON\.stringify\(parsedDraft\)/);
  assert.match(teacher, /announceLunchStarsChange\("beary-settings-updated"\)/);
  assert.match(teacher, /await (?:onSaved|loadDashboard)\(\)/);
  for (const [key, stage, label] of [
    ["toddler", "toddler", "Toddler"],
    ["kid", "kid", "Kid"],
    ["teen", "teen", "Cool teen"],
    ["adult", "adult", "Office adult"],
    ["swole", "swole", "Swole"],
  ]) {
    assert.match(
      teacher,
      new RegExp(`stage: "${stage}", key: "${key}", shortLabel: "${label}"`),
    );
  }
  assert.match(teacher, /aria-label=\{`Stars needed for \$\{BEARY_STAGE_LABELS\[item\.stage\]\}`\}/);
  assert.match(teacher, /min=(?:\{1\}|"1")/);
  assert.match(teacher, /max=(?:\{999\}|"999")/);
  assert.match(teacher, /Save Beary|Save stage goals/i);
});

test("the school palette reads as red, silver, and gold instead of pink and yellow", async () => {
  const [styles, classroomVisuals, layout] = await Promise.all([
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/classroom-visuals.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);
  const root = styles.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1];
  assert.ok(root, "the root palette should be defined");
  const token = (name) => {
    const value = root.match(new RegExp(`--palette-${name}:\\s*(#[\\da-f]{6})`, "i"))?.[1];
    assert.ok(value, `--palette-${name} should be a hex color`);
    return value.toLowerCase();
  };
  const palette = {
    red: token("red"),
    redSoft: token("red-soft"),
    redDeep: token("red-deep"),
    black: token("black"),
    silver: token("silver"),
    silverSoft: token("silver-soft"),
    gold: token("gold"),
    goldSoft: token("gold-soft"),
    goldDeep: token("gold-deep"),
    white: token("white"),
  };

  assert.deepEqual(palette, {
    red: "#c83e43",
    redSoft: "#f9e7e8",
    redDeep: "#861e25",
    black: "#171717",
    silver: "#aab0b8",
    silverSoft: "#eceff2",
    gold: "#b07d20",
    goldSoft: "#f2e5c1",
    goldDeep: "#664707",
    white: "#ffffff",
  });

  const [redR, redG, redB] = rgbFromHex(palette.red);
  assert.ok(redR - redG >= 100 && redR - redB >= 100, "red must be crimson, not pink");
  const [goldR, goldG, goldB] = rgbFromHex(palette.gold);
  assert.ok(goldR - goldG >= 35 && goldG - goldB >= 70, "gold must be antique gold, not lemon yellow");
  const silverChannels = rgbFromHex(palette.silver);
  assert.ok(Math.max(...silverChannels) - Math.min(...silverChannels) <= 16, "silver must stay neutral");
  assert.ok(contrastRatio(palette.white, palette.red) >= 4.5, "white text must remain readable on red");
  assert.ok(contrastRatio(palette.black, palette.gold) >= 4.5, "black text must remain readable on gold");
  assert.ok(contrastRatio(palette.redDeep, palette.redSoft) >= 4.5);
  assert.ok(contrastRatio(palette.goldDeep, palette.goldSoft) >= 4.5);

  const accentBlock = classroomVisuals.match(/CLASSROOM_ACCENT_COLORS\s*=\s*\[([\s\S]*?)\]\s*as const/)?.[1];
  assert.ok(accentBlock, "classroom accent colors should be declared together");
  const accents = [...accentBlock.matchAll(/#[\da-f]{6}/gi)].map(([value]) => value);
  assert.equal(accents.length, 12);
  assert.equal(new Set(accents.map((value) => value.toLowerCase())).size, 12);
  for (const [index, accent] of accents.entries()) {
    const [red, green, blue] = rgbFromHex(accent);
    if (index % 3 === 0) {
      assert.ok(red - green >= 70 && red - blue >= 65, `${accent} should read as red`);
    } else if (index % 3 === 1) {
      assert.ok(red - green >= 25 && green - blue >= 55, `${accent} should read as gold`);
    } else {
      assert.ok(Math.max(red, green, blue) - Math.min(red, green, blue) <= 18, `${accent} should read as silver`);
    }
  }

  const paletteCascade = styles.slice(styles.indexOf("/* Mena palette:"));
  assert.match(
    paletteCascade,
    /\.award-button\s*\{[^}]*background:\s*var\(--palette-red\)[^}]*color:\s*var\(--palette-white\)/,
  );
  assert.doesNotMatch(styles, /#e7a1a5|#d7ad3a|rgba\(231,\s*161,\s*165|rgba\(215,\s*173,\s*58/gi);
  assert.match(layout, /themeColor:\s*"#fcfcfd"/);
});
