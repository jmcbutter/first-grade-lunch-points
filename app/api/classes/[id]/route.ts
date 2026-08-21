import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  normalizedClassName,
  renameClass,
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
    const name = normalizedClassName(body.name);
    return jsonResponse(await renameClass(id, name));
  } catch (error) {
    return routeError(error, "rename class");
  }
}
