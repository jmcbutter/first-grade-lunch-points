import { ApiError, jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import {
  checkLoginThrottle,
  clearLoginFailures,
  createSessionCookie,
  pinMatches,
  recordLoginFailure,
  requireSameOrigin,
} from "@/lib/server/auth";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const body = await readJsonObject(request);
    const pin = body.pin;
    const attemptKey = await checkLoginThrottle(request);

    if (typeof pin !== "string" || !/^\d{4,12}$/u.test(pin)) {
      await recordLoginFailure(attemptKey);
      throw new ApiError(401, "That PIN is not correct.");
    }
    if (!(await pinMatches(request, pin))) {
      await recordLoginFailure(attemptKey);
      throw new ApiError(401, "That PIN is not correct.");
    }
    await clearLoginFailures(attemptKey);

    return jsonResponse(
      { authenticated: true },
      {
        status: 200,
        headers: { "Set-Cookie": await createSessionCookie(request) },
      },
    );
  } catch (error) {
    return routeError(error, "teacher login");
  }
}
