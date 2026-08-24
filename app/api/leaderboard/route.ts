import { jsonResponse, routeError } from "@/lib/server/api";
import { requireAppAccess } from "@/lib/server/auth";
import { getLeaderboard, validLunchGroupId } from "@/lib/server/lunch-stars";

export async function GET(request: Request) {
  try {
    await requireAppAccess(request);
    const requestedLunchGroupId = new URL(request.url).searchParams.get(
      "lunchGroupId",
    );
    const lunchGroupId = requestedLunchGroupId === null
      ? undefined
      : validLunchGroupId(requestedLunchGroupId);
    return jsonResponse(await getLeaderboard(lunchGroupId));
  } catch (error) {
    return routeError(error, "load leaderboard");
  }
}
