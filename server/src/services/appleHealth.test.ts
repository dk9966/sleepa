import { describe, expect, it } from "vitest";
import { appleHealthBody } from "./appleHealth.js";

describe("appleHealthBody", () => {
  it("accepts a night from the phone", () => {
    const body = appleHealthBody.parse({
      nights: [
        {
          day: "2026-09-02",
          totalSleepSeconds: 25200,
          bedtimeStart: "2026-09-01T22:15:00-04:00",
          bedtimeEnd: "2026-09-02T06:15:00-04:00",
        },
      ],
    });
    expect(body.nights).toHaveLength(1);
  });

  it("rejects a bad day", () => {
    expect(() =>
      appleHealthBody.parse({
        nights: [{ day: "09/02/2026", totalSleepSeconds: 100, bedtimeStart: "x" }],
      })
    ).toThrow();
  });
});
