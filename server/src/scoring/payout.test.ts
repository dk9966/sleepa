import { describe, expect, it } from "vitest";
import { allocatePot, applyNoShow, placeShares, weekScore } from "./payout.js";

describe("applyNoShow", () => {
  it("uses -8 when the night never landed", () => {
    expect(applyNoShow(null, false)).toBe(-8);
    expect(applyNoShow(4, true)).toBe(4);
  });
});

describe("weekScore", () => {
  it("sums the best five edges", () => {
    expect(weekScore([1, 8, -8, 3, 2, 0, 5])).toBe(1 + 8 + 3 + 2 + 5);
  });
});

describe("placeShares", () => {
  it("gives winner-take-all on small night fields", () => {
    expect(placeShares("night", 4, false)).toEqual([1]);
    expect(placeShares("night", 5, false)).toEqual([0.7, 0.3]);
  });

  it("splits the top tenth on large public fields", () => {
    expect(placeShares("night", 20, true)).toEqual([0.5, 0.5]);
  });
});

describe("allocatePot", () => {
  it("pays the full pot to the highest edge, split on a tie", () => {
    const payouts = allocatePot({
      kind: "night",
      isPublic: false,
      stakeCents: 1000,
      players: [
        { userId: "ana", score: 2 },
        { userId: "ben", score: 8 },
        { userId: "cam", score: 6 },
        { userId: "dee", score: -6 },
      ],
    });

    const byId = Object.fromEntries(payouts.map((p) => [p.userId, p.payoutCents]));
    expect(byId.ben).toBe(4000);
    expect(byId.ana + byId.cam + byId.dee).toBe(0);
  });

  it("splits a tied first place", () => {
    const payouts = allocatePot({
      kind: "night",
      isPublic: false,
      stakeCents: 1000,
      players: [
        { userId: "a", score: 5 },
        { userId: "b", score: 5 },
      ],
    });

    expect(payouts.every((p) => p.payoutCents === 1000)).toBe(true);
  });

  it("uses 70/30 for five or more in a private night pot", () => {
    const payouts = allocatePot({
      kind: "night",
      isPublic: false,
      stakeCents: 1000,
      players: [
        { userId: "1", score: 10 },
        { userId: "2", score: 8 },
        { userId: "3", score: 3 },
        { userId: "4", score: 1 },
        { userId: "5", score: 0 },
      ],
    });

    const byId = Object.fromEntries(payouts.map((p) => [p.userId, p.payoutCents]));
    expect(byId["1"]).toBe(3500);
    expect(byId["2"]).toBe(1500);
    expect(Object.values(byId).reduce((a, b) => a + b, 0)).toBe(5000);
  });

  it("pools 70/30 when two people tie for first in a five-person night", () => {
    const payouts = allocatePot({
      kind: "night",
      isPublic: false,
      stakeCents: 1000,
      players: [
        { userId: "a", score: 10 },
        { userId: "b", score: 10 },
        { userId: "c", score: 3 },
        { userId: "d", score: 1 },
        { userId: "e", score: 0 },
      ],
    });

    const byId = Object.fromEntries(payouts.map((p) => [p.userId, p.payoutCents]));
    expect(byId.a).toBe(2500);
    expect(byId.b).toBe(2500);
  });

  it("uses 50/30/20 for a week series of four or more", () => {
    const payouts = allocatePot({
      kind: "week",
      isPublic: false,
      stakeCents: 2000,
      players: [
        { userId: "a", score: 20 },
        { userId: "b", score: 10 },
        { userId: "c", score: 5 },
        { userId: "d", score: 0 },
      ],
    });

    const byId = Object.fromEntries(payouts.map((p) => [p.userId, p.payoutCents]));
    expect(byId.a).toBe(4000);
    expect(byId.b).toBe(2400);
    expect(byId.c).toBe(1600);
    expect(byId.d).toBe(0);
  });
});
