import {
  CLASSROOM_AVATAR_MAX_BYTES,
  CLASSROOM_AVATAR_MIME_TYPE,
  CLASSROOM_AVATAR_STORAGE_LIMIT,
} from "@/app/classroom-avatar";

import { ApiError } from "./api";
import {
  ensureDatabase,
  prepare,
  queryAll,
  queryOne,
} from "./database";

const MAX_MULTIPART_BYTES = CLASSROOM_AVATAR_MAX_BYTES + 64 * 1024;
const AVATAR_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/u;

interface AvatarImageRow {
  id: string;
  mimeType: string;
  imageData: number[];
  byteSize: number;
}

export function normalizedAvatarId(value: unknown) {
  if (typeof value !== "string") {
    throw new ApiError(400, "Choose a valid classroom avatar.");
  }
  const avatarId = value.normalize("NFKC").trim().toLowerCase();
  if (!AVATAR_ID_PATTERN.test(avatarId)) {
    throw new ApiError(400, "Choose a valid classroom avatar.");
  }
  return avatarId;
}

function isWebP(bytes: Uint8Array) {
  const declaredSize = bytes.byteLength >= 8
    ? (
        bytes[4]
        | (bytes[5] << 8)
        | (bytes[6] << 16)
        | (bytes[7] << 24)
      ) >>> 0
    : 0;
  const imageChunk = bytes.byteLength >= 16
    ? String.fromCharCode(...bytes.subarray(12, 16))
    : "";
  return (
    bytes.byteLength >= 20
    && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
    && declaredSize + 8 === bytes.byteLength
    && ["VP8 ", "VP8L", "VP8X"].includes(imageChunk)
  );
}

async function boundedRequestBody(request: Request) {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_MULTIPART_BYTES) {
    throw new ApiError(413, "Avatar upload is too large.");
  }
  if (!request.body) throw new ApiError(400, "Choose an avatar to upload.");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    byteLength += value.byteLength;
    if (byteLength > MAX_MULTIPART_BYTES) {
      await reader.cancel();
      throw new ApiError(413, "Avatar upload is too large.");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function readClassroomAvatarUpload(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    throw new ApiError(415, "Upload the avatar as form data.");
  }

  const body = await boundedRequestBody(request);
  const formRequest = new Request(request.url, {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  });
  let form: FormData;
  try {
    form = await formRequest.formData();
  } catch {
    throw new ApiError(400, "Avatar upload could not be read.");
  }
  if ([...form.keys()].some((key) => key !== "avatar")) {
    throw new ApiError(400, "Avatar upload contains an unsupported field.");
  }

  const avatar = form.get("avatar");
  if (!(avatar instanceof File)) {
    throw new ApiError(400, "Choose an avatar to upload.");
  }
  if (
    avatar.type.toLowerCase() !== CLASSROOM_AVATAR_MIME_TYPE
    || avatar.size < 1
    || avatar.size > CLASSROOM_AVATAR_MAX_BYTES
  ) {
    throw new ApiError(400, "Upload a resized WebP avatar no larger than 256 KB.");
  }

  const bytes = new Uint8Array(await avatar.arrayBuffer());
  if (!isWebP(bytes)) {
    throw new ApiError(400, "That file is not a valid WebP avatar.");
  }
  return bytes;
}

export async function listClassroomAvatars() {
  const db = await ensureDatabase();
  const avatars = await queryAll<{ id: string }>(
    db,
    "SELECT id FROM classroom_avatars ORDER BY created_at, id",
  );
  return avatars.map((avatar) => ({ id: avatar.id }));
}

export async function classroomAvatarExists(avatarId: string) {
  const db = await ensureDatabase();
  return Boolean(await queryOne<{ id: string }>(
    db,
    "SELECT id FROM classroom_avatars WHERE id = ?",
    [avatarId],
  ));
}

export async function getClassroomAvatarImage(avatarId: string) {
  const db = await ensureDatabase();
  const avatar = await queryOne<AvatarImageRow>(
    db,
    `SELECT id, mime_type AS mimeType, image_data AS imageData,
            byte_size AS byteSize
     FROM classroom_avatars
     WHERE id = ?`,
    [avatarId],
  );
  if (!avatar) throw new ApiError(404, "Avatar not found.");

  const bytes = Uint8Array.from(avatar.imageData);
  if (
    avatar.mimeType !== CLASSROOM_AVATAR_MIME_TYPE
    || Number(avatar.byteSize) !== bytes.byteLength
    || !isWebP(bytes)
  ) {
    throw new ApiError(500, "Avatar image is unavailable.");
  }
  return { id: avatar.id, mimeType: avatar.mimeType, bytes };
}

export async function replaceClassroomAvatar(
  classId: number,
  bytes: Uint8Array,
) {
  const db = await ensureDatabase();
  const [classroom, avatarCount] = await Promise.all([
    queryOne<{ id: number; avatarId: string | null }>(
      db,
      `SELECT id, avatar_id AS avatarId
       FROM classes
       WHERE id = ? AND archived_at IS NULL`,
      [classId],
    ),
    queryOne<{ count: number }>(db, "SELECT COUNT(*) AS count FROM classroom_avatars"),
  ]);
  if (!classroom) throw new ApiError(404, "Class not found.");
  if (
    !classroom.avatarId
    && Number(avatarCount?.count ?? 0) >= CLASSROOM_AVATAR_STORAGE_LIMIT
  ) {
    throw new ApiError(
      409,
      `Up to ${CLASSROOM_AVATAR_STORAGE_LIMIT} classroom avatars can be stored.`,
    );
  }

  const avatarId = crypto.randomUUID();
  const updatedAt = new Date().toISOString();
  const statements = [
    prepare(
      db,
      `INSERT INTO classroom_avatars
         (id, mime_type, image_data, byte_size, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [avatarId, CLASSROOM_AVATAR_MIME_TYPE, bytes, bytes.byteLength, updatedAt],
    ),
    prepare(
      db,
      "UPDATE classes SET avatar_id = ?, updated_at = ? WHERE id = ? AND archived_at IS NULL",
      [avatarId, updatedAt, classId],
    ),
  ];
  if (classroom.avatarId) {
    statements.push(
      prepare(
        db,
        `DELETE FROM classroom_avatars
         WHERE id = ?
           AND NOT EXISTS (
             SELECT 1 FROM classes WHERE avatar_id = ?
           )`,
        [classroom.avatarId, classroom.avatarId],
      ),
    );
  }
  await db.batch(statements);

  return {
    avatar: { id: avatarId },
    classId,
    updatedClassIds: [classId],
  };
}
