import { jsonResponse, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import { listClassroomAvatars } from "@/lib/server/classroom-avatar-storage";

export async function GET(request: Request) {
  try {
    await requireTeacher(request);
    return jsonResponse({ avatars: await listClassroomAvatars() });
  } catch (error) {
    return routeError(error, "list classroom avatars");
  }
}
