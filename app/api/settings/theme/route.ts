import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  normalizedThemeSettings,
  updateSeasonalTheme,
} from "@/lib/server/lunch-stars";

export async function PATCH(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    const { seasonalTheme } = normalizedThemeSettings(body);
    return jsonResponse(await updateSeasonalTheme(seasonalTheme));
  } catch (error) {
    return routeError(error, "update the board theme");
  }
}
