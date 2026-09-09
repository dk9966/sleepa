import { MIN_SLEEP_SECONDS } from "./constants.js";

export function isValidNight(
  score: number | null | undefined,
  totalSleepSeconds: number
): boolean {
  return (
    typeof score === "number" &&
    Number.isFinite(score) &&
    score >= 0 &&
    totalSleepSeconds >= MIN_SLEEP_SECONDS
  );
}
