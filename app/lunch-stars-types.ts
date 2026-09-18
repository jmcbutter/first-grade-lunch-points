import type { BearyThresholds } from "./beary-thresholds";
import type { BearyStage } from "./beary-stages";
import type { SwoleBearyName } from "./swole-poses";
import type { SeasonalThemeName } from "./seasonal-themes";
import type { LunchGroup } from "./lunch-groups";

export type { BearyThresholds } from "./beary-thresholds";

export type DailyPoints = {
  date: string;
  label: string;
  points: number;
};

export type WeeklyPoints = {
  label: string;
  points: number;
};

export type LunchClass = {
  id: number;
  name: string;
  mascot: string;
  lunchGroupId: number;
  avatarId?: string | null;
  color: string;
  shape?: string;
  today: number;
  week: number;
  month: number;
  daily?: DailyPoints[];
  weekly?: WeeklyPoints[];
};

export type LeaderboardPayload = {
  classes: LunchClass[];
  lunchGroups: LunchGroup[];
  activeLunchGroupId: LunchGroup["id"];
  updatedAt: string;
  schoolTotalToday: number;
  lunchCeremony: {
    triggeredAt: string;
    revealAt: string;
    endsAt: string;
    winnerClassIds: number[];
  } | null;
  bearyThresholds: BearyThresholds;
  swoleBeary: SwoleBearyName;
  seasonalTheme: SeasonalThemeName;
  bearyProgress: {
    dayStartStage: BearyStage;
    earnedStars: number;
    dailyDropLimit: number;
  };
};

export type ActivityItem = {
  id: number;
  batchId: string;
  classId: number;
  className: string;
  mascot: string;
  avatarId?: string | null;
  createdAt: string;
};

export type Timeframe = "today" | "week";

const classroomFriends = [
  { name: "Sunny Bunnies", mascot: "🐰", avatarId: "teacher-avatar-1", color: "#f2a7ae", shape: "heart" },
  { name: "Fantastic Foxes", mascot: "🦊", avatarId: "teacher-avatar-2", color: "#d8b34e", shape: "star" },
  { name: "Happy Frogs", mascot: "🐸", avatarId: "teacher-avatar-3", color: "#c9cbd0", shape: "circle" },
  { name: "Brave Bears", mascot: "🐻", avatarId: "teacher-avatar-4", color: "#e58e99", shape: "diamond" },
  { name: "Wise Owls", mascot: "🦉", avatarId: "teacher-avatar-5", color: "#e5c96f", shape: "flower" },
  { name: "Cool Cats", mascot: "🐱", avatarId: "teacher-avatar-6", color: "#aeb1b8", shape: "cloud" },
] as const;

export const fallbackClasses: LunchClass[] = classroomFriends.map((classroom, index) => ({
  id: index + 1,
  ...classroom,
  lunchGroupId: 1,
  today: 0,
  week: 0,
  month: 0,
  daily: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label) => ({
    date: "",
    label,
    points: 0,
  })),
  weekly: Array.from({ length: 5 }, (_, weekIndex) => ({
    label: `${weekIndex + 1}`,
    points: 0,
  })),
}));
