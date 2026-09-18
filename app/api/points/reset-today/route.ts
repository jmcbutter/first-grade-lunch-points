import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  resetToday,
  validExpectedTotal,
  validLunchGroupId,
} from "@/lib/server/lunch-stars";

export async function POST(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    const allowedKeys = new Set(["expectedTotal", "lunchGroupId"]);
    if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
      return jsonResponse({ error: "Reset details contain an unsupported field." }, 400);
    }
    const lunchGroupId = body.lunchGroupId === undefined
      ? undefined
      : validLunchGroupId(body.lunchGroupId);
    return jsonResponse(await resetToday(
      validExpectedTotal(body.expectedTotal),
      lunchGroupId,
    ));
  } catch (error) {
    return routeError(error, "reset today’s points");
  }
}
