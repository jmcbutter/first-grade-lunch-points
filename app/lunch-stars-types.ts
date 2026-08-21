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
  updatedAt: string;
  schoolTotalToday: number;
};

export type ActivityItem = {
  id: number;
  batchId: string;
  className: string;
  mascot: string;
  createdAt: string;
};

export type Timeframe = "today" | "week" | "month";

const classroomFriends = [
  { name: "Sunny Bunnies", mascot: "🐰", color: "#ff7fa3", shape: "heart" },
  { name: "Fantastic Foxes", mascot: "🦊", color: "#ff914d", shape: "star" },
  { name: "Happy Frogs", mascot: "🐸", color: "#62c96b", shape: "circle" },
  { name: "Brave Bears", mascot: "🐻", color: "#a97a5b", shape: "diamond" },
  { name: "Wise Owls", mascot: "🦉", color: "#8b78d7", shape: "flower" },
  { name: "Cool Cats", mascot: "🐱", color: "#54a8e8", shape: "cloud" },
] as const;

export const fallbackClasses: LunchClass[] = classroomFriends.map((classroom, index) => ({
  id: index + 1,
  ...classroom,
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
