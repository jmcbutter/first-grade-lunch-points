export const CLASSROOM_AVATAR_EDGE_PX = 256;
export const CLASSROOM_AVATAR_MAX_BYTES = 256 * 1024;
export const CLASSROOM_AVATAR_MAX_SOURCE_BYTES = 10 * 1024 * 1024;
export const CLASSROOM_AVATAR_MIME_TYPE = "image/webp";
export const CLASSROOM_AVATAR_LIBRARY_LIMIT = 48;

export type ClassroomAvatarOption = {
  id: string;
};

export function classroomAvatarUrl(avatarId: string) {
  return `/api/avatars/${encodeURIComponent(avatarId)}`;
}
