import { jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import { undoBatch, validBatchId } from "@/lib/server/lunch-stars";

export async function POST(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    return jsonResponse(await undoBatch(validBatchId(body.batchId)));
  } catch (error) {
    return routeError(error, "undo point award");
  }
}
