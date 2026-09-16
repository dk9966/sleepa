import { describe, expect, it } from "vitest";
import { bedtimeByHour, describeGoals, evaluateNight, eventFinished, goalKinds } from "./goals.js";

const goalsAll = {
  requireScore: true,
  minScore: 75,
  requireDuration: true,
  minSleepMinutes: 420,
  requireBedtime: true,
  bedtimeBeforeHour: 23,
};

describe("bedtimeByHour", () => {
  it("passes a 10:30pm bedtime against an 11pm line", () => {
    expect(
      bedtimeByHour("2026-09-01T22:30:00-04:00", "America/New_York", 23)
    ).toBe(true);
  });

  it("fails 11:30pm and 1am against an 11pm line", () => {
    expect(bedtimeByHour("2026-09-01T23:30:00-04:00", "America/New_York", 23)).toBe(false);
    expect(bedtimeByHour("2026-09-02T01:00:00-04:00", "America/New_York", 23)).toBe(false);
  });
});

describe("evaluateNight", () => {
  it("requires every checked goal", () => {
    const hit = evaluateNight(goalsAll, {
      score: 82,
      totalSleepSeconds: 7.5 * 3600,
      bedtimeStart: "2026-09-01T22:15:00-04:00",
      timezone: "America/New_York",
    });
    expect(hit.passed).toBe(true);

    const short = evaluateNight(goalsAll, {
      score: 90,
      totalSleepSeconds: 6 * 3600,
      bedtimeStart: "2026-09-01T22:15:00-04:00",
      timezone: "America/New_York",
    });
    expect(short.passed).toBe(false);
    expect(short.durationOk).toBe(false);
    expect(short.scoreOk).toBe(true);
  });

  it("ignores unchecked goals", () => {
    const scoreOnly = evaluateNight(
      { ...goalsAll, requireDuration: false, requireBedtime: false },
      {
        score: 75,
        totalSleepSeconds: 3 * 3600,
        bedtimeStart: null,
        timezone: "America/New_York",
      }
    );
    expect(scoreOnly.passed).toBe(true);
    expect(scoreOnly.durationOk).toBeNull();
  });
});

describe("eventFinished", () => {
  it("needs every night to pass", () => {
    expect(eventFinished([{ passed: true }, { passed: true }])).toBe(true);
    expect(eventFinished([{ passed: true }, { passed: false }])).toBe(false);
    expect(eventFinished([])).toBe(false);
  });
});

describe("describeGoals", () => {
  it("lists only enabled checkboxes", () => {
    expect(describeGoals(goalsAll)).toBe("in bed by 11:00 pm · 7h sleep · score 75+");
  });
});

describe("goalKinds", () => {
  it("names the enabled goals in the order they read", () => {
    expect(goalKinds(goalsAll)).toEqual(["bedtime", "duration", "score"]);
    expect(goalKinds({ ...goalsAll, requireDuration: false })).toEqual(["bedtime", "score"]);
    expect(
      goalKinds({ ...goalsAll, requireBedtime: false, requireDuration: false, requireScore: false })
    ).toEqual([]);
  });
});
