import { jsonResponse, routeError } from "@/lib/server/api";
import { isTeacherAuthenticated } from "@/lib/server/auth";

export async function GET(request: Request) {
  try {
    return jsonResponse({
      authenticated: await isTeacherAuthenticated(request),
    });
  } catch (error) {
    return routeError(error, "check teacher session");
  }
}
