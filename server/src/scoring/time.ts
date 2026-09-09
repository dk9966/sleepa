import { DateTime } from "luxon";
import { LOCK_HOUR, RESOLVE_HOUR } from "./constants.js";

export function addDays(isoDate: string, days: number): string {
  return DateTime.fromISO(isoDate, { zone: "utc" }).plus({ days }).toISODate()!;
}

export function weekDays(startDay: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(startDay, i));
}

/** Oura day you can still join: the next night whose 9pm lock has not passed. */
export function joinableOuraDay(timeZone: string, now: Date = new Date()): string {
  const local = DateTime.fromJSDate(now, { zone: timeZone });
  const lockToday = local.set({
    hour: LOCK_HOUR,
    minute: 0,
    second: 0,
    millisecond: 0,
  });

  if (local < lockToday) {
    return local.plus({ days: 1 }).toISODate()!;
  }

  return local.plus({ days: 2 }).toISODate()!;
}

export function lockAt(ouraDay: string, timeZone: string): DateTime {
  const wake = DateTime.fromISO(ouraDay, { zone: timeZone });
  return wake.minus({ days: 1 }).set({
    hour: LOCK_HOUR,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
}

export function resolveDeadline(ouraDay: string, timeZone: string): DateTime {
  return DateTime.fromISO(ouraDay, { zone: timeZone }).set({
    hour: RESOLVE_HOUR,
    minute: 0,
    second: 0,
    millisecond: 0,
  });
}

export function canJoinNight(
  ouraDay: string,
  timeZone: string,
  now: Date = new Date()
): boolean {
  return DateTime.fromJSDate(now, { zone: timeZone }) < lockAt(ouraDay, timeZone);
}

export function noShowDue(
  ouraDay: string,
  timeZone: string,
  now: Date = new Date()
): boolean {
  return DateTime.fromJSDate(now, { zone: timeZone }) >= resolveDeadline(ouraDay, timeZone);
}
