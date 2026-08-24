import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import { endLunch, validLunchGroupId } from "@/lib/server/lunch-stars";

export async function POST(request: Request) {
  try {
    await requireTeacher(request);
    const body = request.headers.get("content-type")?.includes("application/json")
      ? await readJsonObject(request)
      : {};
    const lunchGroupId = body.lunchGroupId === undefined
      ? undefined
      : validLunchGroupId(body.lunchGroupId);
    return jsonResponse(await endLunch(lunchGroupId));
  } catch (error) {
    return routeError(error, "end lunch");
  }
}
