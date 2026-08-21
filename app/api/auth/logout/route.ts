import { jsonResponse, routeError } from "@/lib/server/api";
import { clearSessionCookie, requireSameOrigin } from "@/lib/server/auth";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    return jsonResponse(
      { authenticated: false },
      {
        status: 200,
        headers: { "Set-Cookie": clearSessionCookie(request) },
      },
    );
  } catch (error) {
    return routeError(error, "teacher logout");
  }
}
