import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  normalizedBearyThresholds,
  updateBearyThresholds,
} from "@/lib/server/lunch-stars";

export async function PATCH(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    return jsonResponse(
      await updateBearyThresholds(normalizedBearyThresholds(body)),
    );
  } catch (error) {
    return routeError(error, "update Beary’s stage goals");
  }
}
