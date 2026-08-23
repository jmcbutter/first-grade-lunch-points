import { jsonResponse, routeError } from "@/lib/server/api";
import { requireAppAccess } from "@/lib/server/auth";
import { getLeaderboard } from "@/lib/server/lunch-stars";

export async function GET(request: Request) {
  try {
    await requireAppAccess(request);
    return jsonResponse(await getLeaderboard());
  } catch (error) {
    return routeError(error, "load leaderboard");
  }
}
