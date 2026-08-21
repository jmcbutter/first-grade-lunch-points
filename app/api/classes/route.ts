import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  createClass,
  normalizedClassMascot,
  normalizedClassName,
  normalizedClassUpdate,
  updateClass,
  validClassId,
} from "@/lib/server/lunch-stars";

export async function POST(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    const name = normalizedClassName(body.name);
    const mascot = normalizedClassMascot(body);
    return jsonResponse(await createClass(name, mascot), 201);
  } catch (error) {
    return routeError(error, "create class");
  }
}

export async function PATCH(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    const id = validClassId(body.id);
    return jsonResponse(
      await updateClass(id, normalizedClassUpdate(body, true)),
    );
  } catch (error) {
    return routeError(error, "update class");
  }
}
