import { describe, expect, it } from "vitest";
import { fallbackEmail } from "./identity.js";

describe("oauth helpers", () => {
  it("builds a stable local email when Apple hides the address", () => {
    expect(fallbackEmail("apple", "001234.abcd")).toBe("apple-001234abcd@sleepa.local");
  });
});
