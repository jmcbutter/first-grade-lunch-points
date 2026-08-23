import { ApiError, jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import {
  checkLoginThrottle,
  clearLoginFailures,
  createSessionCookie,
  passwordMatches,
  recordLoginFailure,
  requireSameOrigin,
} from "@/lib/server/auth";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const body = await readJsonObject(request);
    const password = body.password ?? body.pin;
    const attemptKey = await checkLoginThrottle(request);

    if (typeof password !== "string" || password.length < 1 || password.length > 128) {
      await recordLoginFailure(attemptKey);
      throw new ApiError(401, "That password is not correct.");
    }
    if (!(await passwordMatches(request, password))) {
      await recordLoginFailure(attemptKey);
      throw new ApiError(401, "That password is not correct.");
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
    return routeError(error, "app login");
  }
}
