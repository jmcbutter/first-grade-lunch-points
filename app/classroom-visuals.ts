export const MAX_CLASSROOMS_PER_GROUP = 12;

export const CLASSROOM_ACCENT_COLORS = [
  "#C52233",
  "#C99218",
  "#B8BDC4",
  "#C52233",
  "#C99218",
  "#B8BDC4",
  "#C52233",
  "#C99218",
  "#B8BDC4",
  "#C52233",
  "#C99218",
  "#B8BDC4",
] as const;

export function classroomAccentColor(classroomId: number) {
  const index = Math.max(0, Math.floor(classroomId) - 1) % CLASSROOM_ACCENT_COLORS.length;
  return CLASSROOM_ACCENT_COLORS[index];
}

export const CLASSROOM_VISUAL_PRESETS = [
  { mascot: "🐰", label: "Bunny", color: CLASSROOM_ACCENT_COLORS[0], shape: "heart" },
  { mascot: "🦊", label: "Fox", color: CLASSROOM_ACCENT_COLORS[1], shape: "star" },
  { mascot: "🐸", label: "Frog", color: CLASSROOM_ACCENT_COLORS[2], shape: "circle" },
  { mascot: "🐻", label: "Bear", color: CLASSROOM_ACCENT_COLORS[3], shape: "diamond" },
  { mascot: "🦉", label: "Owl", color: CLASSROOM_ACCENT_COLORS[4], shape: "flower" },
  { mascot: "🐱", label: "Cat", color: CLASSROOM_ACCENT_COLORS[5], shape: "cloud" },
  { mascot: "🐼", label: "Panda", color: CLASSROOM_ACCENT_COLORS[6], shape: "circle" },
  { mascot: "🦁", label: "Lion", color: CLASSROOM_ACCENT_COLORS[7], shape: "star" },
  { mascot: "🐨", label: "Koala", color: CLASSROOM_ACCENT_COLORS[8], shape: "cloud" },
  { mascot: "🐙", label: "Octopus", color: CLASSROOM_ACCENT_COLORS[9], shape: "flower" },
  { mascot: "🐢", label: "Turtle", color: CLASSROOM_ACCENT_COLORS[10], shape: "diamond" },
  { mascot: "🐝", label: "Bee", color: CLASSROOM_ACCENT_COLORS[11], shape: "heart" },
] as const;

export type ClassroomVisualPreset = (typeof CLASSROOM_VISUAL_PRESETS)[number];
