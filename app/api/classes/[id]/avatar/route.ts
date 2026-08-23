import { jsonResponse, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  createAndAssignClassroomAvatar,
  readClassroomAvatarUpload,
} from "@/lib/server/classroom-avatar-storage";
import { validClassId } from "@/lib/server/lunch-stars";

interface RouteContext {
  params: Promise<{ id: string }> | { id: string };
}

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireTeacher(request);
    const params = await context.params;
    const classId = validClassId(params.id);
    const bytes = await readClassroomAvatarUpload(request);
    return jsonResponse(
      await createAndAssignClassroomAvatar(classId, bytes),
      201,
    );
  } catch (error) {
    return routeError(error, "upload classroom avatar");
  }
}
