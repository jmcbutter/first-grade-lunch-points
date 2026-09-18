import {
  ApiError,
  jsonResponse,
  readJsonObject,
  routeError,
} from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  getLunchGroupSetup,
  setKidBoardLunchGroup,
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
    const hasKidBoardGroup = Object.prototype.hasOwnProperty.call(
      body,
      "kidBoardLunchGroupId",
    );
    const hasLegacyActiveGroup = Object.prototype.hasOwnProperty.call(
      body,
      "activeLunchGroupId",
    );
    if (
      Object.keys(body).length !== 1
      || (!hasKidBoardGroup && !hasLegacyActiveGroup)
    ) {
      throw new ApiError(400, "Provide only the kid board lunch group.");
    }
    const lunchGroupId = validLunchGroupId(
      hasKidBoardGroup ? body.kidBoardLunchGroupId : body.activeLunchGroupId,
    );
    return jsonResponse(await setKidBoardLunchGroup(lunchGroupId));
  } catch (error) {
    return routeError(error, "switch the kid board lunch group");
  }
}
