import { describe, expect, it } from "vitest";
import { minimizeTransfers } from "./settle.js";

describe("minimizeTransfers", () => {
  it("nets a four-person pot down to three payments", () => {
    const transfers = minimizeTransfers([
      { userId: "ana", cents: -1000 },
      { userId: "ben", cents: 3000 },
      { userId: "cam", cents: -1000 },
      { userId: "dee", cents: -1000 },
    ]);

    expect(transfers).toHaveLength(3);
    expect(transfers.every((t) => t.toUserId === "ben")).toBe(true);
    expect(transfers.reduce((sum, t) => sum + t.cents, 0)).toBe(3000);
  });

  it("returns nothing when everyone is square", () => {
    expect(minimizeTransfers([{ userId: "a", cents: 0 }])).toEqual([]);
  });
});
