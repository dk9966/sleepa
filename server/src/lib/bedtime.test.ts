import { describe, expect, it } from "vitest";
import { resolveBedtimeEnd } from "./bedtime.js";

describe("resolveBedtimeEnd", () => {
  it("keeps a stored wake time", () => {
    expect(
      resolveBedtimeEnd("2026-09-14T22:15:00-04:00", "2026-09-15T06:40:00-04:00", 25200)
    ).toBe("2026-09-15T06:40:00-04:00");
  });

  it("fills wake from bedtime plus sleep when none is stored", () => {
    expect(resolveBedtimeEnd("2026-09-14T22:15:00-04:00", null, 8 * 3600)).toBe(
      "2026-09-15T06:15:00.000-04:00"
    );
  });

  it("returns null without a start", () => {
    expect(resolveBedtimeEnd(null, null, 25200)).toBeNull();
  });
});
