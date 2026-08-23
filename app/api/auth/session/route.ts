import { jsonResponse, routeError } from "@/lib/server/api";
import { isAppAuthenticated } from "@/lib/server/auth";

export async function GET(request: Request) {
  try {
    return jsonResponse({
      authenticated: await isAppAuthenticated(request),
    });
  } catch (error) {
    return routeError(error, "check app session");
  }
}
