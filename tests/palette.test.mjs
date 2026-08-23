import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

function cssRule(source, selector) {
  const selectorStart = source.indexOf(selector);
  assert.ok(selectorStart >= 0, `Missing CSS selector: ${selector}`);
  const blockStart = source.indexOf("{", selectorStart + selector.length);
  assert.ok(blockStart >= 0, `Missing CSS block: ${selector}`);

  let depth = 0;
  for (let index = blockStart; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] === "}") depth -= 1;
    if (depth === 0) return source.slice(selectorStart, index + 1);
  }
  assert.fail(`Unclosed CSS block: ${selector}`);
}

function customProperties(rootRule) {
  return new Map(
    [...rootRule.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/giu)].map((match) => [
      match[1],
      match[2].trim(),
    ]),
  );
}

function resolveHex(properties, key, seen = new Set()) {
  assert.ok(!seen.has(key), `Circular CSS variable: ${key}`);
  seen.add(key);
  const value = properties.get(key);
  assert.ok(value, `Missing CSS variable: ${key}`);
  const reference = value.match(/^var\((--[a-z0-9-]+)\)$/iu);
  if (reference) return resolveHex(properties, reference[1], new Set(seen));
  const mix = value.match(
    /^color-mix\(in srgb,\s*var\((--[a-z0-9-]+)\)\s+(\d+(?:\.\d+)?)%,\s*var\((--[a-z0-9-]+)\)\)$/iu,
  );
  if (mix) {
    const proportion = Number.parseFloat(mix[2]) / 100;
    const first = resolveHex(properties, mix[1], new Set(seen));
    const second = resolveHex(properties, mix[3], new Set(seen));
    const channels = [1, 3, 5].map((index) =>
      Math.round(
        Number.parseInt(first.slice(index, index + 2), 16) * proportion
          + Number.parseInt(second.slice(index, index + 2), 16) * (1 - proportion),
      ),
    );
    return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }
  assert.match(value, /^#[0-9a-f]{6}$/iu, `${key} should resolve to a six-digit hex color`);
  return value.toLowerCase();
}

function relativeLuminance(hex) {
  const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(left, right) {
  const leftLuminance = relativeLuminance(left);
  const rightLuminance = relativeLuminance(right);
  return (
    (Math.max(leftLuminance, rightLuminance) + 0.05) /
    (Math.min(leftLuminance, rightLuminance) + 0.05)
  );
}

test("the site exposes one canonical Mena palette with accessible text colors", async () => {
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const root = cssRule(styles, ":root");
  const properties = customProperties(root);

  const canonicalPalette = {
    "--palette-red": "#c52233",
    "--palette-black": "#171717",
    "--palette-silver": "#b8bdc4",
    "--palette-gold": "#c99218",
    "--palette-white": "#ffffff",
  };
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(canonicalPalette).map((key) => [key, resolveHex(properties, key)]),
    ),
    canonicalPalette,
  );
  assert.deepEqual(
    [...new Set([...root.matchAll(/#[0-9a-f]{6}/giu)].map(([color]) => color.toLowerCase()))].sort(),
    Object.values(canonicalPalette).sort(),
    "root palette variants should be mixed from only the five canonical swatches",
  );

  for (const [semantic, palette] of [
    ["--ink", "--palette-black"],
    ["--paper", "--palette-white"],
    ["--navy", "--palette-black"],
    ["--berry", "--palette-red-deep"],
    ["--sun", "--palette-gold"],
    ["--mint", "--palette-silver"],
    ["--blue", "--palette-red"],
    ["--purple", "--palette-silver"],
    ["--line", "--palette-silver"],
    ["--focus", "--palette-red-deep"],
    ["--focus-halo", "--palette-white"],
  ]) {
    assert.equal(properties.get(semantic), `var(${palette})`, `${semantic} should use ${palette}`);
  }

  const foregrounds = ["--ink", "--muted", "--palette-red-deep", "--palette-gold-deep"];
  const lightSurfaces = [
    "--palette-white",
    "--cream",
    "--palette-red-soft",
    "--palette-silver-soft",
    "--palette-gold-soft",
  ];
  for (const foreground of foregrounds) {
    for (const surface of lightSurfaces) {
      const ratio = contrastRatio(
        resolveHex(properties, foreground),
        resolveHex(properties, surface),
      );
      assert.ok(
        ratio >= 4.5,
        `${foreground} on ${surface} should meet 4.5:1 text contrast; received ${ratio.toFixed(2)}:1`,
      );
    }
  }

  assert.ok(
    contrastRatio(resolveHex(properties, "--focus"), resolveHex(properties, "--focus-halo")) >= 3,
    "the focus outline and outer halo should remain visibly distinct",
  );
});

test("keyboard focus uses a two-part indicator on ordinary and hidden controls", async () => {
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const paletteStart = styles.indexOf("/* Mena palette:");
  assert.ok(paletteStart >= 0, "the final palette override should be present");
  const palette = styles.slice(paletteStart);

  const globalFocus = cssRule(styles, "button:focus-visible,");
  assert.match(globalFocus, /outline:\s*4px solid var\(--focus\)/);
  assert.match(globalFocus, /outline-offset:\s*4px/);
  assert.match(globalFocus, /box-shadow:\s*0 0 0 7px var\(--focus-halo\)/);

  const hiddenControlFocus = cssRule(
    palette,
    ".class-avatar-popover > button:focus-visible,",
  );
  assert.match(hiddenControlFocus, /beary-stage-card input:focus-visible/);
  assert.match(hiddenControlFocus, /outline:\s*4px solid var\(--focus\)/);
  assert.match(hiddenControlFocus, /outline-offset:\s*3px/);
  assert.match(hiddenControlFocus, /box-shadow:\s*0 0 0 7px var\(--focus-halo\)/);
});

test("projector and teacher views share the final palette surface and button overrides", async () => {
  const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const paletteStart = styles.indexOf("/* Mena palette:");
  assert.ok(paletteStart >= 0, "the final palette override should be present");
  const palette = styles.slice(paletteStart);

  const projectorBackground = cssRule(palette, ".board-shell");
  assert.match(projectorBackground, /var\(--palette-white\)/);
  assert.match(projectorBackground, /var\(--palette-silver-soft\)/);

  const projectorSurfaces = cssRule(palette, ".scoreboard-toolbar,");
  assert.match(projectorSurfaces, /\.scoreboard/);
  assert.match(projectorSurfaces, /\.school-summary/);
  assert.match(projectorSurfaces, /border-color:\s*var\(--palette-silver\)/);
  assert.match(
    projectorSurfaces,
    /background-color:\s*color-mix\(in srgb, var\(--palette-white\) 78%, var\(--palette-silver-soft\)\)/,
  );

  const projectorControls = cssRule(palette, ".teacher-link,");
  assert.match(projectorControls, /\.timeframe-tabs button\.is-active/);
  assert.match(projectorControls, /background:\s*var\(--palette-black\)/);
  assert.match(projectorControls, /box-shadow:\s*0 4px 0 var\(--palette-gold\)/);
  assert.match(projectorControls, /color:\s*var\(--palette-white\)/);

  const teacherBackground = cssRule(palette, ".teacher-gate,");
  assert.match(teacherBackground, /var\(--palette-white\)/);
  assert.match(teacherBackground, /var\(--palette-silver-soft\)/);

  const teacherSurfaces = cssRule(palette, ".login-card,");
  for (const selector of [
    ".award-panel",
    ".classroom-settings",
    ".beary-settings",
    ".today-reset",
    ".teacher-class-card",
    ".classroom-editor",
    ".class-avatar-popover",
  ]) {
    assert.match(teacherSurfaces, new RegExp(selector.replaceAll(".", "\\.")));
  }
  assert.match(
    teacherSurfaces,
    /background-color:\s*color-mix\(in srgb, var\(--palette-white\) 80%, var\(--palette-silver-soft\)\)/,
  );

  const awardButton = cssRule(palette, ".award-button");
  assert.match(awardButton, /border-color:\s*var\(--palette-black\)/);
  assert.match(awardButton, /background:\s*var\(--palette-red\)/);
  assert.match(awardButton, /color:\s*var\(--palette-black\)/);

  const dangerButtonStart = palette.lastIndexOf(".danger-button {");
  assert.ok(dangerButtonStart >= 0, "the final danger button override should be present");
  const dangerButton = cssRule(palette.slice(dangerButtonStart), ".danger-button");
  assert.match(dangerButton, /background:\s*var\(--palette-red-deep\)/);
  assert.match(dangerButton, /color:\s*var\(--palette-white\)/);
});

test("classroom accents ignore persisted rainbow colors in every render path", async () => {
  const [board, teacher, visuals] = await Promise.all([
    readFile(new URL("../app/LunchStarsBoard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/teacher/TeacherDashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/classroom-visuals.ts", import.meta.url), "utf8"),
  ]);

  assert.match(visuals, /export const CLASSROOM_ACCENT_COLORS = \[/);
  assert.match(visuals, /export function classroomAccentColor\(classroomId: number\)/);
  assert.match(board, /import \{ classroomAccentColor \} from "\.\/classroom-visuals"/);
  assert.equal(
    [...board.matchAll(/"--class-color": classroomAccentColor\(classroom\.id\)/g)].length,
    2,
    "the leaderboard and lunch finale should map classroom ids to palette accents",
  );
  assert.match(teacher, /classroomAccentColor,/);
  assert.equal(
    [...teacher.matchAll(/"--class-color": classroomAccentColor\(classroom\.id\)/g)].length,
    4,
    "teacher cards, classroom editors, selected previews, and award celebrations should use the same palette accents",
  );
  assert.doesNotMatch(board, /"--class-color":\s*classroom\.color/);
  assert.doesNotMatch(teacher, /"--class-color":\s*classroom\.color/);
});

test("browser chrome and celebration effects stay inside the palette", async () => {
  const [styles, layout] = await Promise.all([
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);
  const root = cssRule(styles, ":root");
  const properties = customProperties(root);
  const themeColor = layout.match(/themeColor:\s*"(#[0-9a-f]{6})"/iu);
  assert.ok(themeColor, "viewport metadata should set a theme color");
  assert.equal(themeColor[1].toLowerCase(), resolveHex(properties, "--cream"));

  const magicalLiquid = cssRule(styles, ".school-summary__magic-fill > span");
  for (const token of ["gold", "silver", "red", "white"]) {
    assert.match(
      magicalLiquid,
      new RegExp(`var\\(--palette-${token}\\)`),
      `the magical liquid should use the ${token} school color`,
    );
  }
  assert.doesNotMatch(magicalLiquid, /palette-black|purple|pink|#[0-9a-f]{3,8}/iu);

  const paletteStart = styles.indexOf("/* Mena palette:");
  const palette = styles.slice(paletteStart);
  const effectsStart = palette.indexOf(".star-tower__confetti i:nth-child(1),");
  const effectsEnd = palette.indexOf(".teacher-gate", effectsStart);
  assert.ok(effectsStart >= 0 && effectsEnd > effectsStart, "palette effect overrides should be grouped");
  const effects = palette.slice(effectsStart, effectsEnd);

  for (let index = 1; index <= 10; index += 1) {
    assert.match(effects, new RegExp(`star-tower__confetti i:nth-child\\(${index}\\)`));
  }
  for (let index = 1; index <= 6; index += 1) {
    assert.match(effects, new RegExp(`group-star-bearcat__sparkles i:nth-child\\(${index}\\)`));
  }

  const effectTokens = [
    ...effects.matchAll(/var\(--palette-([a-z-]+)\)/giu),
  ].map((match) => match[1]);
  assert.deepEqual(
    [...new Set(effectTokens)].sort(),
    ["gold", "red", "silver", "white"],
  );
  assert.doesNotMatch(effects, /#[0-9a-f]{3,8}|rgba?\(/iu);
});
