export const MIN_SLEEP_SECONDS = 4 * 60 * 60;
export const MIN_NIGHTS_TO_WAGER = 7;
export const BASELINE_WINDOW = 14;
export const NO_SHOW_EDGE = -8;
export const LOCK_HOUR = 21;
export const RESOLVE_HOUR = 14;

export const NIGHT_SMALL_FIELD_MAX = 4;
export const WEEK_SMALL_FIELD_MAX = 3;
export const PUBLIC_LARGE_FIELD_MIN = 10;
export const PUBLIC_TOP_FRACTION = 0.1;

export type BaselineBucket = "under70" | "70to79" | "80plus";

export function bucketForBaseline(baseline: number): BaselineBucket {
  if (baseline < 70) return "under70";
  if (baseline < 80) return "70to79";
  return "80plus";
}

export const BUCKET_LABEL: Record<BaselineBucket, string> = {
  under70: "Under 70",
  "70to79": "70–79",
  "80plus": "80+",
};
