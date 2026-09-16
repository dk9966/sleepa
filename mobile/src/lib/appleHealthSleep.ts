export type SleepSample = {
  value: number;
  startDate: Date;
  endDate: Date;
};

export type AppleHealthNight = {
  day: string;
  totalSleepSeconds: number;
  bedtimeStart: string;
  bedtimeEnd: string;
};

const ASLEEP = new Set([
  1, // asleepUnspecified / asleep
  3, // core
  4, // deep
  5, // rem
]);
const IN_BED = 0;
const AWAKE = 2;
const SESSION_GAP_MS = 90 * 60 * 1000;
const MIN_SESSION_SECONDS = 30 * 60;

function asDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

function secondsBetween(start: Date, end: Date): number {
  return Math.max(0, (end.getTime() - start.getTime()) / 1000);
}

export function calendarDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).format(date);
}

export function isoInZone(date: Date, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
      hourCycle: "h23",
      minute: "2-digit",
      month: "2-digit",
      second: "2-digit",
      timeZone,
      timeZoneName: "longOffset",
      year: "numeric",
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
  const raw = parts.timeZoneName ?? "GMT+00:00";
  const offset = raw.replace(/^GMT/, "").replace("UTC", "") || "+00:00";
  const normalized = offset === "Z" ? "+00:00" : offset.includes(":") ? offset : `${offset.slice(0, 3)}:${offset.slice(3) || "00"}`;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${normalized}`;
}

function sessionSleepSeconds(session: SleepSample[]): number {
  const asleep = session.filter((sample) => ASLEEP.has(sample.value));
  if (asleep.length > 0) {
    return asleep.reduce((sum, sample) => sum + secondsBetween(sample.startDate, sample.endDate), 0);
  }
  const inBed = session
    .filter((sample) => sample.value === IN_BED)
    .reduce((sum, sample) => sum + secondsBetween(sample.startDate, sample.endDate), 0);
  const awake = session
    .filter((sample) => sample.value === AWAKE)
    .reduce((sum, sample) => sum + secondsBetween(sample.startDate, sample.endDate), 0);
  return Math.max(0, inBed - awake);
}

function sessionBedtime(session: SleepSample[], timeZone: string): string {
  const inBed = session.filter((sample) => sample.value === IN_BED);
  const asleep = session.filter((sample) => ASLEEP.has(sample.value));
  const first = (inBed.length > 0 ? inBed : asleep.length > 0 ? asleep : session).reduce((earliest, sample) =>
    sample.startDate.getTime() < earliest.startDate.getTime() ? sample : earliest
  );
  return isoInZone(first.startDate, timeZone);
}

function clusterSessions(samples: SleepSample[]): SleepSample[][] {
  const sorted = [...samples].sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  const sessions: SleepSample[][] = [];
  for (const sample of sorted) {
    const current = sessions.at(-1);
    if (!current) {
      sessions.push([sample]);
      continue;
    }
    const lastEnd = Math.max(...current.map((item) => item.endDate.getTime()));
    if (sample.startDate.getTime() - lastEnd <= SESSION_GAP_MS) {
      current.push(sample);
    } else {
      sessions.push([sample]);
    }
  }
  return sessions;
}

export function nightsFromSleepSamples(samples: SleepSample[], timeZone: string): AppleHealthNight[] {
  const parsed = samples.map((sample) => ({
    value: sample.value,
    startDate: asDate(sample.startDate),
    endDate: asDate(sample.endDate),
  }));
  const byDay = new Map<string, AppleHealthNight>();

  for (const session of clusterSessions(parsed)) {
    const totalSleepSeconds = Math.round(sessionSleepSeconds(session));
    if (totalSleepSeconds < MIN_SESSION_SECONDS) {
      continue;
    }
    const wake = new Date(Math.max(...session.map((sample) => sample.endDate.getTime())));
    const day = calendarDay(wake, timeZone);
    const night: AppleHealthNight = {
      day,
      totalSleepSeconds,
      bedtimeStart: sessionBedtime(session, timeZone),
      bedtimeEnd: isoInZone(wake, timeZone),
    };
    const existing = byDay.get(day);
    if (!existing || night.totalSleepSeconds > existing.totalSleepSeconds) {
      byDay.set(day, night);
    }
  }

  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}
