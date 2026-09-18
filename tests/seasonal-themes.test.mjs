import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

function javascriptDataUrl(source) {
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(output).toString("base64")}`;
}

async function loadSeasonalThemes() {
  const source = await readFile(
    new URL("../app/seasonal-themes.ts", import.meta.url),
    "utf8",
  );
  return import(javascriptDataUrl(source));
}

function cssRule(source, selector) {
  const selectorStart = source.indexOf(selector);
  assert.ok(selectorStart >= 0, `Missing CSS selector: ${selector}`);
  const blockStart = source.indexOf("{", selectorStart + selector.length);
  let depth = 0;
  for (let index = blockStart; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] === "}") depth -= 1;
    if (depth === 0) return source.slice(selectorStart, index + 1);
  }
  assert.fail(`Unclosed CSS block: ${selector}`);
}

test("the teacher picks from one catalog of seasons that always falls back to everyday", async () => {
  const {
    DEFAULT_SEASONAL_THEME,
    SEASONAL_THEMES,
    SEASONAL_THEME_ORDER,
    SEASON_ORDER,
    isSeasonalTheme,
    normalizeSeasonalTheme,
    seasonalTheme,
    seasonalThemesFor,
  } = await loadSeasonalThemes();

  assert.equal(DEFAULT_SEASONAL_THEME, "everyday");
  assert.equal(SEASONAL_THEME_ORDER[0], "everyday");
  assert.deepEqual(
    [...SEASONAL_THEME_ORDER].sort(),
    Object.keys(SEASONAL_THEMES).sort(),
    "every catalog entry should be offered, and every offer should exist",
  );

  for (const name of SEASONAL_THEME_ORDER) {
    assert.equal(SEASONAL_THEMES[name].name, name, `${name} should know its own id`);
    assert.ok(isSeasonalTheme(name));
  }

  for (const junk of [undefined, null, "", "Fall", "fall", "halloween", 3, {}]) {
    assert.equal(isSeasonalTheme(junk), false, `${String(junk)} is not a theme`);
    assert.equal(normalizeSeasonalTheme(junk), DEFAULT_SEASONAL_THEME);
    assert.equal(seasonalTheme(junk).name, DEFAULT_SEASONAL_THEME);
  }

  const seasons = new Set(SEASON_ORDER.map((season) => season.id));
  for (const name of SEASONAL_THEME_ORDER) {
    assert.ok(
      seasons.has(SEASONAL_THEMES[name].season),
      `${name} belongs to a season the teacher corner lists`,
    );
  }
  assert.deepEqual(
    seasonalThemesFor("fall").map((theme) => theme.name),
    ["fall-leaves", "fall-pumpkins", "fall-foliage"],
  );
  assert.deepEqual(seasonalThemesFor("everyday").map((theme) => theme.name), ["everyday"]);
});

test("every fall theme reads as fall with nothing moving, and skips Halloween", async () => {
  const { SEASONAL_THEMES, SEASONAL_THEME_ORDER, seasonalThemesFor } =
    await loadSeasonalThemes();

  assert.deepEqual(SEASONAL_THEMES.everyday.scatter, []);
  assert.deepEqual(SEASONAL_THEMES.everyday.drift, []);

  const harvestShapes = new Set([
    "maple-leaf",
    "oak-leaf",
    "acorn",
    "pumpkin",
    "squash",
    "wheat",
    "canopy",
  ]);

  for (const theme of seasonalThemesFor("fall")) {
    assert.ok(
      theme.scatter.length >= 6,
      `${theme.name} needs still decorations for a celebrations-off board; found ${theme.scatter.length}`,
    );
    for (const piece of theme.scatter) {
      assert.ok(harvestShapes.has(piece.shape), `${piece.shape} is not a harvest shape`);
      assert.ok(["top", "bottom"].includes(piece.anchor));
      assert.ok(piece.size > 0 && piece.size <= 60, `${theme.name} piece size stays on screen`);
      assert.ok(piece.tint >= 1 && piece.tint <= 4);
    }
  }

  // Jack-o'-lanterns, ghosts, bats and spiders are deliberately absent: the
  // harvest themes are for classrooms that do not mark Halloween.
  const catalog = JSON.stringify(SEASONAL_THEME_ORDER.map((name) => SEASONAL_THEMES[name]));
  assert.doesNotMatch(catalog, /halloween|jack-o|lantern|ghost|bat\b|spider|witch|skull/iu);
});

test("drifting leaves fall in their own lanes, at their own pace", async () => {
  const { seasonalThemesFor } = await loadSeasonalThemes();

  const drifting = seasonalThemesFor("fall").filter((theme) => theme.drift.length > 0);
  assert.ok(drifting.length >= 1, "at least one fall theme should have falling leaves");

  for (const theme of drifting) {
    const lanes = theme.drift.map((leaf) => leaf.x);
    assert.equal(
      new Set(lanes).size,
      lanes.length,
      `${theme.name} leaves should not share a lane`,
    );
    assert.equal(
      new Set(theme.drift.map((leaf) => `${leaf.duration}:${leaf.delay}`)).size,
      theme.drift.length,
      `${theme.name} leaves should not fall in lockstep`,
    );
    for (const leaf of theme.drift) {
      assert.ok(leaf.x >= 0 && leaf.x <= 100, "a lane should stay on the board");
      assert.ok(
        leaf.duration >= 10,
        `${theme.name} leaves should drift, not race; found ${leaf.duration}s`,
      );
      assert.ok(leaf.delay >= 0 && leaf.delay < leaf.duration + 10);
      assert.ok(leaf.sway > 0, "a leaf should swing on the way down");
      assert.notEqual(leaf.spin, 0, "a leaf should turn over on the way down");
      assert.ok(["maple-leaf", "oak-leaf"].includes(leaf.shape));
    }
  }
});

test("the chosen theme is stored, served, and replayed on the projected board", async () => {
  const [
    { SEASONAL_THEME_ORDER },
    schema,
    database,
    migration,
    server,
    route,
    types,
    board,
  ] = await Promise.all([
    loadSeasonalThemes(),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/database.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0012_chubby_darkstar.sql", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/settings/theme/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lunch-stars-types.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(schema, /export const themeSettings = sqliteTable\(\s*"theme_settings"/);
  assert.match(schema, /seasonalTheme: text\("seasonal_theme"\)[\s\S]*\.default\("everyday"\)/);
  assert.match(database, /CREATE TABLE IF NOT EXISTS theme_settings/);
  assert.match(database, /INSERT OR IGNORE INTO theme_settings/);
  assert.match(migration, /CREATE TABLE `theme_settings`/);

  // A new theme is only usable once every CHECK constraint knows its name, so
  // the catalog and the three copies of that list are compared directly.
  for (const name of SEASONAL_THEME_ORDER) {
    for (const [label, source] of [
      ["the Drizzle schema", schema],
      ["the runtime bootstrap", database],
      ["migration 0012", migration],
    ]) {
      assert.ok(
        source.includes(`'${name}'`),
        `${label} should allow the ${name} theme; add a migration when the catalog grows`,
      );
    }
  }

  // The bootstrap only re-runs its create batch when a table is missing.
  assert.match(database, /'classes', 'theme_settings', 'beary_settings'/);
  assert.match(database, /if \(tableCount < 12\) \{/);

  assert.match(server, /seasonal_theme AS seasonalTheme\s*\n\s*FROM theme_settings/);
  assert.match(server, /MAX\(updated_at\) FROM theme_settings/);
  assert.match(server, /seasonalTheme: seasonalThemeName,/);
  assert.match(server, /export async function updateSeasonalTheme/);
  assert.match(server, /Theme settings contain an unsupported field/);
  assert.match(route, /requireTeacher\(request\)/);
  assert.match(route, /normalizedThemeSettings\(body\)/);
  assert.match(types, /seasonalTheme: SeasonalThemeName;/);

  assert.match(board, /seasonalTheme: normalizeSeasonalTheme\(candidate\.seasonalTheme\)/);
  assert.match(board, /data-seasonal-theme=\{activeSeason\.name\}/);
  assert.match(board, /data-season=\{activeSeason\.season\}/);
  assert.match(board, /<SeasonalDecor theme=\{activeSeason\.name\} \/>/);
});

test("a season repaints the stage only, and never moves without permission", async () => {
  const [{ SEASONAL_THEME_ORDER }, styles, decor] = await Promise.all([
    loadSeasonalThemes(),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/SeasonalDecor.tsx", import.meta.url), "utf8"),
  ]);

  for (const name of SEASONAL_THEME_ORDER) {
    const tokens = cssRule(styles, `[data-seasonal-theme="${name}"]`);
    for (const token of [
      "--season-wash",
      "--season-tint-1",
      "--season-tint-2",
      "--season-tint-3",
      "--season-tint-4",
    ]) {
      assert.match(tokens, new RegExp(`${token}:`), `${name} should define ${token}`);
    }
  }

  // Season colors live on their own themed blocks. Keeping them out of :root
  // is what lets the palette test keep guaranteeing the school's contrast.
  const root = cssRule(styles, ":root");
  assert.doesNotMatch(root, /--season-/);

  const stage = cssRule(styles, '.board-shell[data-season="fall"]');
  assert.match(stage, /var\(--season-wash\)/);
  assert.doesNotMatch(
    styles,
    /\[data-season(?:al-theme)?[^\]]*\]\s+(?:\.scoreboard|\.leaderboard-lane|\.star-tower)\b/u,
    "a theme should not restyle the scoreboard, the lanes or the stars",
  );

  const drift = cssRule(styles, ".seasonal-drift i");
  assert.match(drift, /animation: seasonal-leaf-fall/);
  assert.match(
    cssRule(styles, ".board-shell.motion-off .seasonal-drift"),
    /display: none/,
  );
  const reducedMotion = styles.slice(styles.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reducedMotion, /\.seasonal-drift \{\s*display: none;/);

  // Decorations are drawn, not typed, so no emoji font can turn a harvest
  // pumpkin into a jack-o'-lantern on someone else's projector.
  assert.match(decor, /<svg viewBox="0 0 64 64"/);
  assert.doesNotMatch(decor, /[\u{1F300}-\u{1FAFF}]/u);
});
