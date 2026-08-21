import { jsonResponse, routeError } from "@/lib/server/api";
import { getLeaderboard } from "@/lib/server/lunch-stars";

export async function GET() {
  try {
    return jsonResponse(await getLeaderboard());
  } catch (error) {
    return routeError(error, "load leaderboard");
  }
}
