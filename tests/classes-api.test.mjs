import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("teacher-created classes use a protected and bounded API", async () => {
  const [route, service, pointsRoute, visuals] = await Promise.all([
    readFile(new URL("../app/api/classes/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/server/lunch-stars.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/points/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/classroom-visuals.ts", import.meta.url), "utf8"),
  ]);

  assert.match(route, /export async function POST\(request: Request\)/);
  assert.match(route, /await requireTeacher\(request\)/);
  assert.match(route, /normalizedClassName\(body\.name\)/);
  assert.match(route, /normalizedClassMascot\(body\)/);
  assert.match(route, /createClass\(name, mascot\), 201/);

  assert.match(visuals, /export const MAX_CLASSROOMS = 12/);
  assert.match(visuals, /export const CLASSROOM_VISUAL_PRESETS/);
  assert.match(service, /Class details contain an unsupported field/);
  assert.match(service, /Choose an available classroom friend/);
  assert.match(service, /COALESCE\(MAX\(id\), 0\) \+ 1/);
  assert.match(service, /COALESCE\(MAX\(sort_order\), 0\) \+ 1/);
  assert.match(service, /duplicate\.name = \? COLLATE NOCASE/);
  assert.match(service, /duplicate\.mascot = \?/);
  assert.match(service, /A class with that name already exists/);
  assert.match(service, /That classroom friend is already in use/);

  assert.match(pointsRoute, /body\.classIds\.length > MAX_CLASSROOMS/);
  assert.match(pointsRoute, /Choose between one and \$\{MAX_CLASSROOMS\} classes/);
});
