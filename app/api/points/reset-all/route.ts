import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  resetAllStars,
  validResetAllConfirmation,
} from "@/lib/server/lunch-stars";

export async function POST(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    const allowedKeys = new Set(["confirmation"]);
    if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
      return jsonResponse({ error: "Reset details contain an unsupported field." }, 400);
    }
    validResetAllConfirmation(body.confirmation);
    return jsonResponse(await resetAllStars());
  } catch (error) {
    return routeError(error, "reset all points");
  }
}
