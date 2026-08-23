export type BearyThresholds = {
  toddler: number;
  kid: number;
  teen: number;
  adult: number;
  swole: number;
};

export const DEFAULT_BEARY_THRESHOLDS: Readonly<BearyThresholds> = {
  toddler: 10,
  kid: 20,
  teen: 30,
  adult: 40,
  swole: 50,
};

export const DEFAULT_BEARY_DAILY_DROP_LIMIT = 0;

export const BEARY_THRESHOLD_KEYS = [
  "toddler",
  "kid",
  "teen",
  "adult",
  "swole",
] as const satisfies readonly (keyof BearyThresholds)[];

export function validBearyDailyDropLimit(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= 999;
}
