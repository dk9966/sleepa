import { describe, expect, it } from "vitest";
import { fallbackEmail } from "./identity.js";
import { appleAudienceMismatch } from "./oauth.js";

describe("oauth helpers", () => {
  it("builds a stable local email when Apple hides the address", () => {
    expect(fallbackEmail("apple", "001234.abcd")).toBe("apple-001234abcd@sleepa.local");
  });

  it("explains when an Apple token was issued for a different app", () => {
    expect(appleAudienceMismatch("host.exp.Exponent", ["app.edge.sleep"])).toBe(
      "Invalid Apple token (issued for host.exp.Exponent, expected app.edge.sleep)"
    );
    expect(appleAudienceMismatch("app.edge.sleep", ["app.edge.sleep"])).toBeUndefined();
  });
});
