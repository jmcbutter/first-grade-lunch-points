import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  archiveClass,
  normalizedClassUpdate,
  updateClass,
  validClassId,
} from "@/lib/server/lunch-stars";

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    const params = await context.params;
    const id = validClassId(params.id);
    return jsonResponse(await updateClass(id, normalizedClassUpdate(body)));
  } catch (error) {
    return routeError(error, "update class");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    await requireTeacher(request);
    const params = await context.params;
    const id = validClassId(params.id);
    return jsonResponse(await archiveClass(id));
  } catch (error) {
    return routeError(error, "remove class");
  }
}
