import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  normalizedBearySettings,
  updateBearySettings,
} from "@/lib/server/lunch-stars";

export async function PATCH(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    return jsonResponse(
      await updateBearySettings(normalizedBearySettings(body)),
    );
  } catch (error) {
    return routeError(error, "update Beary’s settings");
  }
}
