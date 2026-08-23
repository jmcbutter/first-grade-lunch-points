import { routeError } from "@/lib/server/api";
import { requireAppAccess } from "@/lib/server/auth";
import {
  classroomAvatarExists,
  getClassroomAvatarImage,
  normalizedAvatarId,
} from "@/lib/server/classroom-avatar-storage";

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
}

export async function GET(request: Request, context: RouteContext) {
  try {
    await requireAppAccess(request);
    const params = await context.params;
    const avatarId = normalizedAvatarId(params.id);
    const etag = `"${avatarId}"`;
    const cacheHeaders = {
      "Cache-Control": "private, no-cache",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
    };
    if (
      request.headers.get("if-none-match") === etag
      && await classroomAvatarExists(avatarId)
    ) {
      return new Response(null, { status: 304, headers: cacheHeaders });
    }

    const avatar = await getClassroomAvatarImage(avatarId);
    return new Response(avatar.bytes, {
      headers: {
        ...cacheHeaders,
        "Content-Length": String(avatar.bytes.byteLength),
        "Content-Type": avatar.mimeType,
      },
    });
  } catch (error) {
    return routeError(error, "load classroom avatar");
  }
}
