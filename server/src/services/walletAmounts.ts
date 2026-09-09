import { HttpError } from "../lib/http.js";

export const MIN_DEPOSIT_CENTS = 500;
export const MAX_DEPOSIT_CENTS = 50_000;
export const MIN_WITHDRAW_CENTS = 1_000;
export const MIN_TRANSFER_CENTS = 100;
export const MIN_CARD_TRANSFER_CENTS = MIN_DEPOSIT_CENTS;
export const MAX_TRANSFER_CENTS = MAX_DEPOSIT_CENTS;

export function assertDepositAmount(cents: number): void {
  if (!Number.isInteger(cents) || cents < MIN_DEPOSIT_CENTS || cents > MAX_DEPOSIT_CENTS) {
    throw new HttpError(400, "Add between $5 and $500");
  }
}

export function assertWithdrawAmount(
  cents: number,
  availableCents: number,
  payoutsEnabled: boolean
): void {
  if (!payoutsEnabled) {
    throw new HttpError(400, "Link a bank account before cashing out");
  }
  if (!Number.isInteger(cents) || cents < MIN_WITHDRAW_CENTS) {
    throw new HttpError(400, "Cash out at least $10");
  }
  if (cents > availableCents) {
    throw new HttpError(402, "Not enough in your wallet", {
      code: "insufficient_funds",
      neededCents: cents,
      availableCents,
    });
  }
}

export function assertTransferAmount(cents: number, source: "wallet" | "card"): void {
  const min = source === "card" ? MIN_CARD_TRANSFER_CENTS : MIN_TRANSFER_CENTS;
  if (!Number.isInteger(cents) || cents < min || cents > MAX_TRANSFER_CENTS) {
    throw new HttpError(
      400,
      source === "card" ? "Card sends are $5 to $500" : "Send between $1 and $500"
    );
  }
}
