import { describe, expect, it } from "vitest";
import { splitFinishers } from "./payout.js";

describe("splitFinishers", () => {
  it("splits the pool evenly among people who hit the goal", () => {
    const payouts = splitFinishers({
      stakeCents: 1000,
      players: [
        { userId: "ana", finished: true },
        { userId: "ben", finished: true },
        { userId: "cam", finished: false },
        { userId: "dee", finished: false },
      ],
    });
    const byId = Object.fromEntries(payouts.map((p) => [p.userId, p.payoutCents]));
    expect(byId.ana).toBe(2000);
    expect(byId.ben).toBe(2000);
    expect(byId.cam).toBe(0);
    expect(byId.dee).toBe(0);
  });

  it("refunds everyone if nobody finishes", () => {
    const payouts = splitFinishers({
      stakeCents: 500,
      players: [
        { userId: "a", finished: false },
        { userId: "b", finished: false },
      ],
    });
    expect(payouts.every((p) => p.payoutCents === 500)).toBe(true);
  });

  it("returns the stake when everyone finishes", () => {
    const payouts = splitFinishers({
      stakeCents: 1000,
      players: [
        { userId: "a", finished: true },
        { userId: "b", finished: true },
      ],
    });
    expect(payouts.every((p) => p.payoutCents === 1000)).toBe(true);
  });
});
