import { DateTime } from "luxon";

export type EventGoals = {
  requireScore: boolean;
  minScore: number;
  requireDuration: boolean;
  minSleepMinutes: number;
  requireBedtime: boolean;
  bedtimeBeforeHour: number;
};

export type NightSample = {
  score: number | null;
  totalSleepSeconds: number;
  bedtimeStart: string | null;
  timezone: string;
};

export type GoalKind = "bedtime" | "duration" | "score";

export type NightChecks = {
  scoreOk: boolean | null;
  durationOk: boolean | null;
  bedtimeOk: boolean | null;
  passed: boolean;
};

export function goalsEnabled(goals: EventGoals): boolean {
  return goals.requireScore || goals.requireDuration || goals.requireBedtime;
}

/** Minutes from noon so 1am counts as later than 11pm. */
export function eveningMinutes(hour: number, minute: number): number {
  const wrapped = hour < 12 ? hour + 24 : hour;
  return wrapped * 60 + minute;
}

export function bedtimeByHour(
  bedtimeStart: string | null,
  timeZone: string,
  beforeHour: number
): boolean {
  if (!bedtimeStart) {
    return false;
  }
  const local = DateTime.fromISO(bedtimeStart, { setZone: true }).setZone(timeZone);
  if (!local.isValid) {
    return false;
  }
  return eveningMinutes(local.hour, local.minute) <= eveningMinutes(beforeHour, 0);
}

export function evaluateNight(goals: EventGoals, night: NightSample): NightChecks {
  const scoreOk = goals.requireScore
    ? night.score !== null && night.score >= goals.minScore
    : null;
  const durationOk = goals.requireDuration
    ? night.totalSleepSeconds >= goals.minSleepMinutes * 60
    : null;
  const bedtimeOk = goals.requireBedtime
    ? bedtimeByHour(night.bedtimeStart, night.timezone, goals.bedtimeBeforeHour)
    : null;

  const checks = [scoreOk, durationOk, bedtimeOk].filter(
    (value): value is boolean => value !== null
  );
  const passed = checks.length > 0 && checks.every(Boolean);

  return { scoreOk, durationOk, bedtimeOk, passed };
}

export function eventFinished(nights: { passed: boolean }[]): boolean {
  return nights.length > 0 && nights.every((night) => night.passed);
}

export function goalKinds(goals: EventGoals): GoalKind[] {
  const kinds: GoalKind[] = [];
  if (goals.requireBedtime) {
    kinds.push("bedtime");
  }
  if (goals.requireDuration) {
    kinds.push("duration");
  }
  if (goals.requireScore) {
    kinds.push("score");
  }
  return kinds;
}

export function describeGoals(goals: EventGoals): string {
  const parts: string[] = [];
  if (goals.requireBedtime) {
    const hour = goals.bedtimeBeforeHour % 12 || 12;
    const suffix = goals.bedtimeBeforeHour >= 12 ? "pm" : "am";
    parts.push(`in bed by ${hour}:00 ${suffix}`);
  }
  if (goals.requireDuration) {
    const hours = Math.round((goals.minSleepMinutes / 60) * 10) / 10;
    parts.push(`${hours}h sleep`);
  }
  if (goals.requireScore) {
    parts.push(`score ${goals.minScore}+`);
  }
  return parts.join(" · ") || "no goals";
}
