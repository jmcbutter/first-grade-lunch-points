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
  const [themeSource, poseSource] = await Promise.all([
    readFile(new URL("../app/seasonal-themes.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/swole-poses.ts", import.meta.url), "utf8"),
  ]);
  const linked = themeSource.replaceAll(
    '"./swole-poses"',
    JSON.stringify(javascriptDataUrl(poseSource)),
  );
  return import(javascriptDataUrl(linked));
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

function relativeLuminance(hex) {
  const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(left, right) {
  const values = [relativeLuminance(left), relativeLuminance(right)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

/** The two colors the board prints straight onto its wash, from `:root`. */
function shellTextColors(styles) {
  const root = cssRule(styles, ":root");
  const properties = new Map(
    [...root.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/giu)].map((match) => [match[1], match[2].trim()]),
  );
  const resolve = (key) => {
    const value = properties.get(key);
    assert.ok(value, `Missing CSS variable: ${key}`);
    const reference = value.match(/^var\((--[a-z0-9-]+)\)$/iu);
    if (reference) return resolve(reference[1]);
    const mix = value.match(
      /^color-mix\(in srgb,\s*var\((--[a-z0-9-]+)\)\s+(\d+(?:\.\d+)?)%,\s*var\((--[a-z0-9-]+)\)\)$/iu,
    );
    if (mix) {
      const proportion = Number.parseFloat(mix[2]) / 100;
      const [first, second] = [resolve(mix[1]), resolve(mix[3])];
      const channels = [1, 3, 5].map((index) =>
        Math.round(
          Number.parseInt(first.slice(index, index + 2), 16) * proportion +
            Number.parseInt(second.slice(index, index + 2), 16) * (1 - proportion),
        ),
      );
      return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
    }
    return value.toLowerCase();
  };
  // The board title uses the ink colour and the date line uses the deep red.
  return { "--ink": resolve("--ink"), "--palette-red-deep": resolve("--palette-red-deep") };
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

  const seasons = new Set(SEASON_ORDER.map((entry) => entry.id));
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

test("a season brings its own Swole Bearies and keeps a teacher's in-season pick", async () => {
  const {
    SEASONAL_THEMES,
    SEASONAL_THEME_ORDER,
    SEASON_ORDER,
    resolvedSwoleBeary,
    swoleBeariesForTheme,
  } = await loadSeasonalThemes();
  const { SWOLE_BEARIES, SWOLE_BEARY_ORDER } = await import(
    javascriptDataUrl(await readFile(new URL("../app/swole-poses.ts", import.meta.url), "utf8"))
  );

  for (const entry of SEASON_ORDER) {
    assert.ok(entry.swoleBearies.length > 0, `${entry.id} needs at least one Beary`);
    for (const name of entry.swoleBearies) {
      assert.ok(SWOLE_BEARIES[name], `${entry.id} offers an unknown Beary: ${name}`);
    }
  }
  assert.deepEqual(
    [...SEASON_ORDER.find((entry) => entry.id === "everyday").swoleBearies],
    [...SWOLE_BEARY_ORDER],
    "the all-year season should keep every costume available whatever the date",
  );

  for (const name of SEASONAL_THEME_ORDER) {
    const theme = SEASONAL_THEMES[name];
    assert.ok(
      swoleBeariesForTheme(name).includes(theme.featuredSwoleBeary),
      `${name} features a Beary its own season does not offer`,
    );
  }

  // Each fall theme leads with a different costume, so switching themes
  // changes the board's character and not only its colours.
  const featured = SEASONAL_THEME_ORDER
    .filter((name) => SEASONAL_THEMES[name].season === "fall")
    .map((name) => SEASONAL_THEMES[name].featuredSwoleBeary);
  assert.equal(new Set(featured).size, featured.length, "two fall themes share a Beary");

  // An in-season pick is kept; one from another season stands aside for the
  // theme's own Beary rather than putting a winter costume in a fall wood.
  assert.equal(resolvedSwoleBeary("fall-pumpkins", "cheer"), "cheer");
  assert.equal(resolvedSwoleBeary("fall-pumpkins", "football"), "football");
  assert.equal(resolvedSwoleBeary("everyday", "band"), "band");
  assert.equal(
    resolvedSwoleBeary("fall-foliage", "from-another-season"),
    SEASONAL_THEMES["fall-foliage"].featuredSwoleBeary,
  );
  assert.equal(resolvedSwoleBeary("not-a-theme", "cheer"), "cheer");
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
    "leaf-pile",
    "branch",
    "pumpkin",
    "squash",
    "wheat",
    "corn-stalk",
    "hay-bale",
    "scarecrow",
    "tree",
    "canopy",
  ]);

  for (const theme of seasonalThemesFor("fall")) {
    assert.ok(
      theme.scatter.length >= 8,
      `${theme.name} needs scenery for a celebrations-off board; found ${theme.scatter.length}`,
    );
    for (const piece of theme.scatter) {
      assert.ok(harvestShapes.has(piece.shape), `${piece.shape} is not a harvest shape`);
      assert.ok(["top", "bottom"].includes(piece.anchor));
      assert.ok(piece.tint >= 1 && piece.tint <= 4);
    }
  }

  // No two fall themes lean on the same scenery, which is what made an
  // earlier pass of these themes read as one theme in three colours.
  const signatures = seasonalThemesFor("fall").map(
    (theme) => new Set(theme.scatter.map((piece) => piece.shape)),
  );
  for (let left = 0; left < signatures.length; left += 1) {
    for (let right = left + 1; right < signatures.length; right += 1) {
      const shared = [...signatures[left]].filter((shape) => signatures[right].has(shape));
      assert.ok(
        shared.length < Math.min(signatures[left].size, signatures[right].size),
        `two fall themes are built from the same shapes: ${shared.join(", ")}`,
      );
    }
  }

  // Jack-o'-lanterns, ghosts, bats and spiders are deliberately absent: the
  // harvest themes are for classrooms that do not mark Halloween.
  const catalog = JSON.stringify(SEASONAL_THEME_ORDER.map((name) => SEASONAL_THEMES[name]));
  assert.doesNotMatch(catalog, /halloween|jack-o|lantern|ghost|bat\b|spider|witch|skull/iu);
});

test("scenery stands in the margins a projector leaves beside the scoreboard", async () => {
  const { seasonalThemesFor } = await loadSeasonalThemes();
  const [board, styles] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);

  // The stage is a fixed maximum width centred in the viewport, so a 1920×1080
  // projector leaves a column of known width down each side. Scenery that
  // strayed out of those columns would sit behind the opaque classroom cards.
  const stage = cssRule(styles, ".projector-stage");
  const stageWidth = stage.match(/width:\s*min\((\d+)px/u);
  assert.ok(stageWidth, ".projector-stage should cap its width");
  const margin = (1920 - Number(stageWidth[1])) / 2;
  const perVmin = 1080 / 100;

  for (const theme of seasonalThemesFor("fall")) {
    for (const piece of theme.scatter) {
      // Treetops are background depth and are meant to reach over the stage.
      if (piece.shape === "canopy") continue;
      const centre = (piece.x / 100) * 1920;
      const half = (piece.size * perVmin) / 2;
      const inLeftMargin = centre + half <= margin + 1;
      const inRightMargin = centre - half >= 1920 - margin - 1;
      // The header band above the stage is clear across its middle.
      const inHeaderGap = piece.anchor === "top" && piece.y < 4 && piece.x > 30 && piece.x < 70;
      assert.ok(
        inLeftMargin || inRightMargin || inHeaderGap,
        `${theme.name}'s ${piece.shape} at x=${piece.x}% size=${piece.size}vmin would sit behind the scoreboard`,
      );
    }
  }

  assert.match(board, /<SeasonalDecor theme=\{activeSeason\.name\} \/>/);
});

test("loose leaves travel their own way, in their own lanes, at their own pace", async () => {
  const { SEASONAL_THEMES, seasonalThemesFor } = await loadSeasonalThemes();

  const fall = seasonalThemesFor("fall");
  assert.ok(
    fall.every((theme) => theme.drift.length > 0),
    "every fall theme should have leaves of its own",
  );
  assert.deepEqual(
    [...new Set(fall.map((theme) => theme.driftMotion))].sort(),
    ["fall", "tumble"],
    "the fall themes should not all move their leaves the same way",
  );
  assert.equal(SEASONAL_THEMES["fall-pumpkins"].driftMotion, "tumble");

  for (const theme of fall) {
    const lanes = theme.drift.map((leaf) => leaf.lane);
    assert.equal(new Set(lanes).size, lanes.length, `${theme.name} leaves share a lane`);
    assert.equal(
      new Set(theme.drift.map((leaf) => `${leaf.duration}:${leaf.delay}`)).size,
      theme.drift.length,
      `${theme.name} leaves travel in lockstep`,
    );
    for (const leaf of theme.drift) {
      assert.ok(leaf.lane >= 0 && leaf.lane <= 100, "a lane should stay on the board");
      assert.ok(
        leaf.duration >= 10,
        `${theme.name} leaves should drift, not race; found ${leaf.duration}s`,
      );
      assert.ok(leaf.delay >= 0 && leaf.delay < leaf.duration + 10);
      assert.ok(leaf.sway > 0, "a leaf should swing on the way");
      assert.notEqual(leaf.spin, 0, "a leaf should turn over on the way");
      assert.ok(["maple-leaf", "oak-leaf"].includes(leaf.shape));
    }
    // A tumbling leaf rolls along the ground, so its lane is a height.
    if (theme.driftMotion === "tumble") {
      assert.ok(
        theme.drift.every((leaf) => leaf.lane <= 15),
        `${theme.name} should roll its leaves near the floor`,
      );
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

  // The board is served the costume the season actually puts on, and saving a
  // different season dresses Beary for it.
  assert.match(server, /const swoleBeary = resolvedSwoleBeary\(/);
  assert.match(server, /const changedSeason = seasonalThemeFromRow\(previous\) !== savedTheme;/);
  assert.match(server, /SEASONAL_THEMES\[savedTheme\]\.featuredSwoleBeary/);
  assert.match(server, /UPDATE beary_settings\s*\n\s*SET swole_beary = \?/);

  assert.match(board, /seasonalTheme: normalizeSeasonalTheme\(candidate\.seasonalTheme\)/);
  assert.match(board, /data-seasonal-theme=\{activeSeason\.name\}/);
  assert.match(board, /data-season=\{activeSeason\.season\}/);
});

test("the teacher corner offers the season's Bearies and says what a season changes", async () => {
  const teacher = await readFile(
    new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url),
    "utf8",
  );

  assert.match(teacher, /const seasonSwoleBearies = swoleBeariesForTheme\(seasonalTheme\)/);
  assert.match(teacher, /\{seasonSwoleBearies\.map\(\(name\) => \{/);
  assert.doesNotMatch(
    teacher,
    /\{SWOLE_BEARY_ORDER\.map/,
    "the Swole picker should follow the season, not list every costume",
  );
  assert.match(teacher, /theme\.featuredSwoleBeary/);
  assert.match(teacher, /Changing season\s*\n?\s*also dresses Beary for it/);
});

test("a season repaints the stage only, keeps its text readable, and never moves without permission", async () => {
  const [{ SEASONAL_THEME_ORDER, SEASONAL_THEMES }, styles, decor] = await Promise.all([
    loadSeasonalThemes(),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/SeasonalDecor.tsx", import.meta.url), "utf8"),
  ]);

  for (const name of SEASONAL_THEME_ORDER) {
    const tokens = cssRule(styles, `[data-seasonal-theme="${name}"]`);
    for (const token of [
      "--season-wash",
      "--season-sky",
      "--season-tint-1",
      "--season-tint-2",
      "--season-tint-3",
      "--season-tint-4",
    ]) {
      assert.match(tokens, new RegExp(`${token}:`), `${name} should define ${token}`);
    }

    // The board title and date print straight onto the wash, so every stop of
    // a themed wash has to clear the same 4.5:1 the school palette does.
    const foregrounds = shellTextColors(styles);
    const wash = tokens.match(/--season-wash:[^;]+;/u)[0];
    for (const [stop] of wash.matchAll(/#[0-9a-f]{6}/giu)) {
      for (const [label, foreground] of Object.entries(foregrounds)) {
        const ratio = contrastRatio(foreground, stop.toLowerCase());
        assert.ok(
          ratio >= 4.5,
          `${name}: ${label} on wash stop ${stop} is only ${ratio.toFixed(2)}:1`,
        );
      }
    }
  }

  // Two themes that share a wash would look alike however different their
  // scenery is, which is the failure this whole pass was fixing.
  const washes = SEASONAL_THEME_ORDER.map(
    (name) => cssRule(styles, `[data-seasonal-theme="${name}"]`).match(/--season-wash:[^;]+;/u)[0],
  );
  assert.equal(new Set(washes).size, washes.length, "two themes share a wash");

  // Season colors live on their own themed blocks. Keeping them out of :root
  // is what lets the palette test keep guaranteeing the school's contrast.
  assert.doesNotMatch(cssRule(styles, ":root"), /--season-/);

  const stage = cssRule(styles, '.board-shell[data-season="fall"]');
  assert.match(stage, /var\(--season-wash\)/);
  assert.match(stage, /var\(--season-sky\)/);
  assert.doesNotMatch(
    styles,
    /\[data-season(?:al-theme)?[^\]]*\]\s+(?:\.scoreboard|\.leaderboard-lane|\.star-tower)\b/u,
    "a theme should not restyle the scoreboard, the lanes or the stars",
  );

  // The board title and date are the only text printed over the decor layer.
  // Overhead scenery is placed for a projector's side margins, so it has to
  // come out at widths where those margins are gone rather than sit behind
  // the header. Nothing else can reach the header band.
  const headerGuard = styles.slice(styles.indexOf("@media (max-width: 1799px)"));
  assert.match(
    headerGuard,
    /\.seasonal-decor__piece\[data-anchor="top"\]:not\(\[data-shape="canopy"\]\) \{\s*display: none;/,
  );

  // Standing scenery leans in a breeze; loose leaves fall or tumble.
  assert.match(styles, /@keyframes seasonal-breeze \{/);
  assert.match(styles, /@keyframes seasonal-leaf-fall \{/);
  assert.match(styles, /@keyframes seasonal-leaf-tumble \{/);
  assert.match(
    cssRule(styles, '.seasonal-drift[data-motion="fall"] i'),
    /animation-name: seasonal-leaf-fall/,
  );
  assert.match(
    cssRule(styles, '.seasonal-drift[data-motion="tumble"] i'),
    /animation-name: seasonal-leaf-tumble/,
  );
  assert.match(decor, /data-motion=\{active\.driftMotion\}/);

  // Celebrations off and reduced motion both stop every seasonal animation,
  // and take the loose leaves away rather than freezing them mid-air.
  assert.match(
    cssRule(styles, ".board-shell.motion-off .seasonal-drift"),
    /display: none/,
  );
  const reducedMotion = styles.slice(styles.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reducedMotion, /\.seasonal-drift \{\s*display: none;/);
  assert.match(reducedMotion, /\.seasonal-decor__piece \{\s*animation: none;/);

  // Every shape the catalog names has to be drawn, and drawn as SVG, so no
  // emoji font can turn a harvest pumpkin into a jack-o'-lantern.
  assert.match(decor, /<svg viewBox="0 0 64 64"/);
  assert.doesNotMatch(decor, /[\u{1F300}-\u{1FAFF}]/u);
  for (const name of SEASONAL_THEME_ORDER) {
    for (const piece of SEASONAL_THEMES[name].scatter) {
      assert.ok(
        decor.includes(`${piece.shape}:`) || decor.includes(`"${piece.shape}":`),
        `${piece.shape} is placed on the board but never drawn`,
      );
    }
  }
});
