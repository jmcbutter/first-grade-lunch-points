export const CLASSROOM_AVATAR_OPTIONS = [
  { key: "teacher-1", label: "Teacher in yellow", src: "/teacher-avatar-1.png" },
  { key: "teacher-2", label: "Teacher in teal", src: "/teacher-avatar-2.png" },
  { key: "teacher-3", label: "Teacher in pink with glasses", src: "/teacher-avatar-3.png" },
  { key: "teacher-4", label: "Teacher in mint", src: "/teacher-avatar-4.png" },
  { key: "teacher-5", label: "Teacher in blush pink", src: "/teacher-avatar-5.png" },
  { key: "teacher-6", label: "Teacher with auburn hair", src: "/teacher-avatar-6.png" },
] as const;

export type ClassroomAvatarKey = (typeof CLASSROOM_AVATAR_OPTIONS)[number]["key"];

export const INITIAL_AVATAR_KEYS_BY_CLASS_ID: Record<number, ClassroomAvatarKey> = {
  1: "teacher-1",
  2: "teacher-2",
  3: "teacher-3",
  4: "teacher-4",
  5: "teacher-5",
  6: "teacher-6",
};

export function classroomAvatarOption(key: string | null | undefined) {
  return CLASSROOM_AVATAR_OPTIONS.find((option) => option.key === key);
}
