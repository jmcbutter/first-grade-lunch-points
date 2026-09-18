import { ApiError, jsonResponse, readJsonObject, routeError } from "@/lib/server/api";
import { requireTeacher } from "@/lib/server/auth";
import {
  awardPoints,
  MAX_CLASSROOMS_PER_GROUP,
  validClassId,
  validLunchGroupId,
} from "@/lib/server/lunch-stars";

export async function POST(request: Request) {
  try {
    await requireTeacher(request);
    const body = await readJsonObject(request);
    if (!Array.isArray(body.classIds)) {
      throw new ApiError(400, "Choose at least one class.");
    }
    if (
      body.classIds.length < 1
      || body.classIds.length > MAX_CLASSROOMS_PER_GROUP
    ) {
      throw new ApiError(
        400,
        `Choose between one and ${MAX_CLASSROOMS_PER_GROUP} classes.`,
      );
    }

    const classIds = body.classIds.map(validClassId);
    const lunchGroupId = body.lunchGroupId === undefined
      ? undefined
      : validLunchGroupId(body.lunchGroupId);
    if (new Set(classIds).size !== classIds.length) {
      throw new ApiError(400, "Each class can only receive one point per award.");
    }

    return jsonResponse(await awardPoints(classIds, lunchGroupId), 201);
  } catch (error) {
    return routeError(error, "award points");
  }
}
