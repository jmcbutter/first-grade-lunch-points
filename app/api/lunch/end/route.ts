import { jsonResponse, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import { endLunch } from "@/lib/server/lunch-stars";

export async function POST(request: Request) {
  try {
    await requireTeacher(request);
    return jsonResponse(await endLunch());
  } catch (error) {
    return routeError(error, "end lunch");
  }
}
