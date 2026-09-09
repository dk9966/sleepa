import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { canJoinNight, joinableOuraDay, noShowDue } from "./time.js";

const tz = "America/New_York";

describe("joinableOuraDay", () => {
  it("treats a Monday before 9pm as Tuesday's Oura day", () => {
    const monday8pm = DateTime.fromISO("2026-08-31T20:00:00", { zone: tz }).toJSDate();
    expect(joinableOuraDay(tz, monday8pm)).toBe("2026-09-01");
  });

  it("skips tonight after the 9pm lock", () => {
    const monday10pm = DateTime.fromISO("2026-08-31T22:00:00", { zone: tz }).toJSDate();
    expect(joinableOuraDay(tz, monday10pm)).toBe("2026-09-02");
  });
});

describe("canJoinNight", () => {
  it("blocks joining after 9pm the evening before", () => {
    const before = DateTime.fromISO("2026-08-31T20:59:00", { zone: tz }).toJSDate();
    const after = DateTime.fromISO("2026-08-31T21:00:00", { zone: tz }).toJSDate();
    expect(canJoinNight("2026-09-01", tz, before)).toBe(true);
    expect(canJoinNight("2026-09-01", tz, after)).toBe(false);
  });
});

describe("noShowDue", () => {
  it("applies at 2pm on the Oura day", () => {
    const morning = DateTime.fromISO("2026-09-01T13:59:00", { zone: tz }).toJSDate();
    const afternoon = DateTime.fromISO("2026-09-01T14:00:00", { zone: tz }).toJSDate();
    expect(noShowDue("2026-09-01", tz, morning)).toBe(false);
    expect(noShowDue("2026-09-01", tz, afternoon)).toBe(true);
  });
});
