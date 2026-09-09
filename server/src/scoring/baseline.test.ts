import { describe, expect, it } from "vitest";
import { computeBaseline, computeEdge, median } from "./baseline.js";
import { MIN_NIGHTS_TO_WAGER } from "./constants.js";
import { isValidNight } from "./validity.js";

describe("median", () => {
  it("returns the middle value for odd lists", () => {
    expect(median([9, 1, 5])).toBe(5);
  });

  it("averages the two middle values for even lists", () => {
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe("computeBaseline", () => {
  it("returns null until seven valid nights exist", () => {
    expect(computeBaseline([70, 71, 72, 73, 74, 75])).toBeNull();
    expect(computeBaseline(Array(MIN_NIGHTS_TO_WAGER).fill(80))).toBe(80);
  });

  it("uses the last 14 nights and a median so one disaster night does not tank it", () => {
    const scores = [
      40, 82, 83, 81, 84, 80, 82, 83, 81, 84, 80, 82, 83, 81, 84,
    ];
    const baseline = computeBaseline(scores);
    expect(baseline).toBe(82);
  });
});

describe("computeEdge", () => {
  it("is tonight minus the frozen baseline", () => {
    expect(computeEdge(79, 71)).toBe(8);
    expect(computeEdge(84, 90)).toBe(-6);
  });
});

describe("isValidNight", () => {
  it("requires a score and at least four hours of sleep", () => {
    expect(isValidNight(80, 4 * 3600)).toBe(true);
    expect(isValidNight(80, 4 * 3600 - 1)).toBe(false);
    expect(isValidNight(null, 8 * 3600)).toBe(false);
  });
});
