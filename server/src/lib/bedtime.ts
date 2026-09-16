import { DateTime } from "luxon";

export function resolveBedtimeEnd(
  bedtimeStart: string | null | undefined,
  bedtimeEnd: string | null | undefined,
  totalSleepSeconds: number
): string | null {
  if (bedtimeEnd) {
    return bedtimeEnd;
  }
  if (!bedtimeStart || totalSleepSeconds <= 0) {
    return null;
  }
  const dt = DateTime.fromISO(bedtimeStart, { setZone: true }).plus({ seconds: totalSleepSeconds });
  return dt.isValid ? dt.toISO() : null;
}
