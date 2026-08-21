const TIME_ZONE = "America/Chicago";

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

export interface ScoreBucket {
  start: string;
  end: string;
}

export interface DailyScoreBucket extends ScoreBucket {
  date: string;
  label: string;
}

export interface WeeklyScoreBucket extends ScoreBucket {
  label: string;
}

export interface LeaderboardWindow {
  today: ScoreBucket;
  week: ScoreBucket;
  month: ScoreBucket;
  daily: DailyScoreBucket[];
  weekly: WeeklyScoreBucket[];
  earliest: string;
  now: string;
}

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-CA-u-hc-h23", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function numericParts(date: Date, includeTime = false) {
  const parts = (includeTime ? dateTimeFormatter : dateFormatter).formatToParts(
    date,
  );
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: includeTime ? value("hour") : 0,
    minute: includeTime ? value("minute") : 0,
    second: includeTime ? value("second") : 0,
  };
}

function addDays(date: CalendarDate, days: number): CalendarDate {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function localMidnight(date: CalendarDate) {
  const desired = Date.UTC(date.year, date.month - 1, date.day);
  let guess = desired;

  // Converges on the UTC instant represented by midnight in Chicago, including
  // across daylight-saving transitions.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const represented = numericParts(new Date(guess), true);
    const representedAsUtc = Date.UTC(
      represented.year,
      represented.month - 1,
      represented.day,
      represented.hour,
      represented.minute,
      represented.second,
    );
    const adjustment = desired - representedAsUtc;
    guess += adjustment;
    if (adjustment === 0) break;
  }

  return new Date(guess).toISOString();
}

function startOfWeek(date: CalendarDate) {
  const weekday = new Date(
    Date.UTC(date.year, date.month - 1, date.day),
  ).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

function dateKey(date: CalendarDate) {
  return `${date.year.toString().padStart(4, "0")}-${date.month
    .toString()
    .padStart(2, "0")}-${date.day.toString().padStart(2, "0")}`;
}

function weekdayLabel(date: CalendarDate) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

function weekLabel(date: CalendarDate) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }).format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

export function leaderboardWindow(now = new Date()): LeaderboardWindow {
  const localToday = numericParts(now);
  const today: CalendarDate = {
    year: localToday.year,
    month: localToday.month,
    day: localToday.day,
  };
  const tomorrow = addDays(today, 1);
  const monday = startOfWeek(today);
  const nextMonday = addDays(monday, 7);
  const monthStart: CalendarDate = {
    year: today.year,
    month: today.month,
    day: 1,
  };
  const nextMonth: CalendarDate =
    today.month === 12
      ? { year: today.year + 1, month: 1, day: 1 }
      : { year: today.year, month: today.month + 1, day: 1 };

  const daily = Array.from({ length: 5 }, (_, index) => {
    const date = addDays(monday, index);
    return {
      date: dateKey(date),
      label: weekdayLabel(date),
      start: localMidnight(date),
      end: localMidnight(addDays(date, 1)),
    };
  });

  const weekly = Array.from({ length: 5 }, (_, index) => {
    const start = addDays(monthStart, index * 7);
    const unboundedEnd = addDays(start, 7);
    const startIso = localMidnight(start);
    const monthEndIso = localMidnight(nextMonth);
    return {
      label: index === 4 ? "29+" : weekLabel(start),
      start: startIso < monthEndIso ? startIso : monthEndIso,
      end: localMidnight(unboundedEnd) < monthEndIso
        ? localMidnight(unboundedEnd)
        : monthEndIso,
    };
  });

  const starts = [localMidnight(monthStart), localMidnight(monday)];

  return {
    today: {
      start: localMidnight(today),
      end: localMidnight(tomorrow),
    },
    week: {
      start: localMidnight(monday),
      end: localMidnight(nextMonday),
    },
    month: {
      start: localMidnight(monthStart),
      end: localMidnight(nextMonth),
    },
    daily,
    weekly,
    earliest: starts.sort()[0],
    now: now.toISOString(),
  };
}
