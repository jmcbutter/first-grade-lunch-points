import { ApiError, jsonResponse, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import { getRecentActivity, validLunchGroupId } from "@/lib/server/lunch-stars";

export async function GET(request: Request) {
  try {
    await requireTeacher(request);
    const searchParams = new URL(request.url).searchParams;
    const requestedLimit = searchParams.get("limit");
    const limit = requestedLimit === null ? 20 : Number(requestedLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new ApiError(400, "Activity limit must be between 1 and 50.");
    }

    const requestedLunchGroupId = searchParams.get("lunchGroupId");
    const lunchGroupId = requestedLunchGroupId === null
      ? undefined
      : validLunchGroupId(requestedLunchGroupId);
    return jsonResponse(await getRecentActivity(lunchGroupId, limit));
  } catch (error) {
    return routeError(error, "load recent activity");
  }
}
