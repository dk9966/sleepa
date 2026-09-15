import { describe, expect, it } from "vitest";
import {
  assertDepositAmount,
  assertTransferAmount,
  assertWithdrawAmount,
  MAX_DEPOSIT_CENTS,
  MIN_CARD_TRANSFER_CENTS,
  MIN_DEPOSIT_CENTS,
  MIN_TRANSFER_CENTS,
  MIN_WITHDRAW_CENTS,
  walletMovementTotals,
} from "./walletAmounts.js";
import { identityRequirementsDue, recipientCanReceive, splitDisplayName } from "./walletPayouts.js";
import { HttpError } from "../lib/http.js";

describe("wallet amounts", () => {
  it("accepts a $10 deposit", () => {
    expect(() => assertDepositAmount(1000)).not.toThrow();
  });

  it("rejects deposits below the floor", () => {
    expect(() => assertDepositAmount(MIN_DEPOSIT_CENTS - 1)).toThrow(HttpError);
  });

  it("rejects deposits above the ceiling", () => {
    expect(() => assertDepositAmount(MAX_DEPOSIT_CENTS + 1)).toThrow(HttpError);
  });

  it("requires a linked bank before cash out", () => {
    try {
      assertWithdrawAmount(MIN_WITHDRAW_CENTS, 5000, false);
      throw new Error("expected throw");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(400);
    }
  });

  it("rejects a cash out bigger than the balance", () => {
    try {
      assertWithdrawAmount(2000, 1000, true);
      throw new Error("expected throw");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(402);
      expect((error as HttpError).extra.code).toBe("insufficient_funds");
    }
  });

  it("accepts a $5 or $8 cash out", () => {
    expect(() => assertWithdrawAmount(500, 1000, true)).not.toThrow();
    expect(() => assertWithdrawAmount(800, 1000, true)).not.toThrow();
  });

  it("accepts a $1 wallet send", () => {
    expect(() => assertTransferAmount(MIN_TRANSFER_CENTS, "wallet")).not.toThrow();
  });

  it("rejects a wallet send under $1", () => {
    expect(() => assertTransferAmount(MIN_TRANSFER_CENTS - 1, "wallet")).toThrow(HttpError);
  });

  it("requires $5 for a card send", () => {
    expect(() => assertTransferAmount(MIN_TRANSFER_CENTS, "card")).toThrow(HttpError);
    expect(() => assertTransferAmount(MIN_CARD_TRANSFER_CENTS, "card")).not.toThrow();
  });
});

describe("wallet movement totals", () => {
  it("splits posted entries, wins, and cash-outs", () => {
    expect(
      walletMovementTotals([
        { kind: "deposit", status: "posted", amountCents: 5000 },
        { kind: "entry", status: "posted", amountCents: -1000 },
        { kind: "win", status: "posted", amountCents: 1800 },
        { kind: "withdrawal", status: "pending", amountCents: -2000 },
        { kind: "transfer_out", status: "failed", amountCents: -500 },
      ])
    ).toEqual({ spentCents: 1000, earnedCents: 1800, withdrawnCents: 2000 });
  });
});

describe("payout readiness", () => {
  it("treats active recipient transfers as ready", () => {
    expect(
      recipientCanReceive({
        configuration: {
          recipient: {
            capabilities: { stripe_balance: { stripe_transfers: { status: "active" } } },
          },
        },
      })
    ).toBe(true);
  });

  it("asks for identity when transfers are not active", () => {
    expect(
      identityRequirementsDue({
        configuration: {
          recipient: {
            capabilities: { stripe_balance: { stripe_transfers: { status: "restricted" } } },
          },
        },
        requirements: {
          entries: [{ status: "currently_due", restricts_capabilities: true }],
        },
      })
    ).toBe(true);
  });

  it("splits a full name", () => {
    expect(splitDisplayName("Daniel Ku", "a@b.com")).toEqual({
      firstName: "Daniel",
      lastName: "Ku",
    });
  });

  it("reuses a single name when there is no last name", () => {
    expect(splitDisplayName("Daniel", "a@b.com")).toEqual({
      firstName: "Daniel",
      lastName: "Daniel",
    });
  });

  it("does not ask for identity after transfers are active", () => {
    expect(
      identityRequirementsDue({
        configuration: {
          recipient: {
            capabilities: { stripe_balance: { stripe_transfers: { status: "active" } } },
          },
        },
        requirements: {
          entries: [{ status: "currently_due", restricts_capabilities: true }],
        },
      })
    ).toBe(false);
  });
});
