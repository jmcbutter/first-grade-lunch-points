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

export const BEARY_THRESHOLD_KEYS = [
  "toddler",
  "kid",
  "teen",
  "adult",
  "swole",
] as const satisfies readonly (keyof BearyThresholds)[];
