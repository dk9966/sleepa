/** A night is named after the day you wake up, and 9pm local locks it in. */
const LOCK_HOUR = 21;

/** Calendar day (YYYY-MM-DD) that `date` falls on in `timeZone`. */
export function calendarDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).format(date);
}

export function addDays(day: string, delta: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, (date ?? 1) + delta));
  return next.toISOString().slice(0, 10);
}

/** Earliest night you can still stake, matching the server's 9pm lock. */
export function firstJoinableNight(timeZone: string, now: Date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(now)
  );
  return addDays(calendarDay(now, timeZone), hour < LOCK_HOUR ? 1 : 2);
}
