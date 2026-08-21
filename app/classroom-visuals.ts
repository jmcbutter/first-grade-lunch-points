export const MAX_CLASSROOMS = 12;

export const CLASSROOM_VISUAL_PRESETS = [
  { mascot: "🐰", label: "Bunny", color: "#FF7FA3", shape: "heart" },
  { mascot: "🦊", label: "Fox", color: "#FF914D", shape: "star" },
  { mascot: "🐸", label: "Frog", color: "#62C96B", shape: "circle" },
  { mascot: "🐻", label: "Bear", color: "#A97A5B", shape: "diamond" },
  { mascot: "🦉", label: "Owl", color: "#8B78D7", shape: "flower" },
  { mascot: "🐱", label: "Cat", color: "#54A8E8", shape: "cloud" },
  { mascot: "🐼", label: "Panda", color: "#4F889E", shape: "circle" },
  { mascot: "🦁", label: "Lion", color: "#D99132", shape: "star" },
  { mascot: "🐨", label: "Koala", color: "#6D82C5", shape: "cloud" },
  { mascot: "🐙", label: "Octopus", color: "#C565AE", shape: "flower" },
  { mascot: "🐢", label: "Turtle", color: "#4BA384", shape: "diamond" },
  { mascot: "🐝", label: "Bee", color: "#D69A29", shape: "heart" },
] as const;

export type ClassroomVisualPreset = (typeof CLASSROOM_VISUAL_PRESETS)[number];
