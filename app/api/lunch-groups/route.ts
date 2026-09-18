import {
  ApiError,
  jsonResponse,
  readJsonObject,
  routeError,
} from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  getLunchGroupSetup,
  setActiveLunchGroup,
  validLunchGroupId,
} from "@/lib/server/lunch-stars";

export async function GET(request: Request) {
  try {
    await requireTeacher(request);
    return jsonResponse(await getLunchGroupSetup());
  } catch (error) {
    return routeError(error, "load lunch groups");
  }
}

export async function PATCH(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    if (
      Object.keys(body).length !== 1
      || !Object.prototype.hasOwnProperty.call(body, "activeLunchGroupId")
    ) {
      throw new ApiError(400, "Provide only the active lunch group.");
    }
    const lunchGroupId = validLunchGroupId(body.activeLunchGroupId);
    return jsonResponse(await setActiveLunchGroup(lunchGroupId));
  } catch (error) {
    return routeError(error, "switch lunch group");
  }
}
