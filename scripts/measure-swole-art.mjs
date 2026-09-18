/**
 * Reports the numbers a new Swole Beary costume needs in app/swole-poses.ts.
 *
 *   node scripts/measure-swole-art.mjs beary-swole-cheer-sprite-1.webp ...
 *
 * `headCenterX` is the midpoint of the eye pair, which is the landmark the pose
 * registration lines up. Pick one pose as the costume's reference, then give the
 * others `registrationOffsetX = referenceOffset - poseOffset * visualScale` so
 * every frame's head lands on the same line. `contentBox` drives `frameScale`,
 * `sceneOffsetX` and `mouthDistanceFromBottom`; see the comments in the manifest.
 */
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const TOP_FRACTION = Number(process.env.TOP_FRACTION ?? 0.3);
/** BOX="x0,y0,x1,y1" limits the eye search to that rectangle. */
const BOX = process.env.BOX
  ? process.env.BOX.split(",").map(Number)
  : null;

async function measure(file) {
  const { data, info } = await sharp(await readFile(`public/${file}`))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  let minX = width, maxX = -1, minY = height, maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 16) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { width, height, content: { minX, maxX, minY, maxY }, eyes: eyePair(data, info) };
}

/**
 * The eyes are the only pair of small, level, similar-sized white blobs in the
 * head. The size and spacing limits keep jersey letters, gloves, shoes and
 * megaphone decals out of the result.
 */
function eyePair(data, { width, height }) {
  const limit = BOX ? Math.min(height, BOX[3]) : Math.floor(height * TOP_FRACTION);
  const startY = BOX ? Math.max(0, BOX[1]) : 0;
  const startX = BOX ? Math.max(0, BOX[0]) : 0;
  const endX = BOX ? Math.min(width, BOX[2]) : width;
  const seen = new Uint8Array(width * limit);
  const isWhite = (x, y) => {
    const o = (y * width + x) * 4;
    const [r, g, b, a] = [data[o], data[o + 1], data[o + 2], data[o + 3]];
    return a > 128 && r > 200 && g > 200 && b > 200
      && Math.max(r, g, b) - Math.min(r, g, b) < 30;
  };
  const blobs = [];
  for (let y = startY; y < limit; y += 1) {
    for (let x = startX; x < endX; x += 1) {
      if (seen[y * width + x] || !isWhite(x, y)) continue;
      const stack = [[x, y]];
      seen[y * width + x] = 1;
      let head = 0, sumX = 0, sumY = 0, n = 0;
      let minX = x, maxX = x, minY = y, maxY = y;
      while (head < stack.length) {
        const [cx, cy] = stack[head];
        head += 1;
        sumX += cx; sumY += cy; n += 1;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < startX || ny < startY || nx >= endX || ny >= limit) continue;
          if (seen[ny * width + nx] || !isWhite(nx, ny)) continue;
          seen[ny * width + nx] = 1;
          stack.push([nx, ny]);
        }
      }
      const boxWidth = maxX - minX + 1;
      const boxHeight = maxY - minY + 1;
      const ratio = boxWidth / boxHeight;
      if (n >= 150 && n <= 6000 && ratio > 0.45 && ratio < 2.2) {
        blobs.push({ n, cx: sumX / n, cy: sumY / n, w: boxWidth });
      }
    }
  }
  let best = null;
  for (let i = 0; i < blobs.length; i += 1) {
    for (let j = i + 1; j < blobs.length; j += 1) {
      const [a, b] = [blobs[i], blobs[j]];
      // Beary tumbles, so the pair can sit at any angle: measure the gap along
      // the eye axis rather than assuming the two are level.
      const gap = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      const sizeRatio = Math.min(a.n, b.n) / Math.max(a.n, b.n);
      if (
        gap < width * 0.06 || gap > width * 0.16
        || sizeRatio < 0.55 || Math.max(a.w, b.w) > width * 0.08
      ) continue;
      const score = (a.n + b.n) * sizeRatio;
      if (!best || score > best.score) {
        best = { score, midX: (a.cx + b.cx) / 2, midY: (a.cy + b.cy) / 2, gap };
      }
    }
  }
  return best;
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("usage: node scripts/measure-swole-art.mjs <file in public/> ...");
  process.exit(1);
}
for (const file of files) {
  const { width, height, content, eyes } = await measure(file);
  const box = `content=[${content.minX}..${content.maxX} x ${content.minY}..${content.maxY}]`;
  console.log(
    file.padEnd(34),
    `${width}x${height}`.padEnd(11),
    box.padEnd(34),
    eyes
      ? `headCenterX=${eyes.midX.toFixed(1)} eyeY=${eyes.midY.toFixed(1)} eyeGap=${eyes.gap.toFixed(0)} offsetFromCentre=${(eyes.midX - width / 2).toFixed(1)}`
      : "no eye pair found — raise TOP_FRACTION or measure by hand",
  );
}
