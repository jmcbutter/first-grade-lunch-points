import { ApiError, jsonResponse, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import { getRecentActivity } from "@/lib/server/lunch-stars";

export async function GET(request: Request) {
  try {
    await requireTeacher(request);
    const requestedLimit = new URL(request.url).searchParams.get("limit");
    const limit = requestedLimit === null ? 20 : Number(requestedLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new ApiError(400, "Activity limit must be between 1 and 50.");
    }

    return jsonResponse(await getRecentActivity(limit));
  } catch (error) {
    return routeError(error, "load recent activity");
  }
}
