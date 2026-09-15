export type ChargePoolItem = {
  id: string;
  chargeId: string;
  amountCents: number;
  usedCents: number;
};

export type ChargeSlice = {
  id: string;
  chargeId: string;
  amount: number;
};

export function takeChargeSources(
  pool: ChargePoolItem[],
  amountCents: number
): { slices: ChargeSlice[]; remainder: number } {
  let left = amountCents;
  const slices: ChargeSlice[] = [];
  for (const item of pool) {
    if (left <= 0) {
      break;
    }
    const remaining = item.amountCents - item.usedCents;
    if (remaining <= 0 || !item.chargeId) {
      continue;
    }
    const amount = Math.min(remaining, left);
    slices.push({ id: item.id, chargeId: item.chargeId, amount });
    left -= amount;
  }
  return { slices, remainder: left };
}

export function hasPayoutDestination(
  accounts: Array<{ deleted?: unknown; object?: string | null }>
) {
  return accounts.some(
    (item) => !item.deleted && (item.object === "bank_account" || item.object === "card")
  );
}

export function instantPayoutDestination(
  accounts: Array<{
    id?: string;
    deleted?: unknown;
    available_payout_methods?: ReadonlyArray<string | null> | null;
  }>
): string | null {
  return (
    accounts.find(
      (item) => !item.deleted && item.id && item.available_payout_methods?.includes("instant")
    )?.id ?? null
  );
}

export function instantPayoutFailure(message: string) {
  if (/daily volume/i.test(message)) {
    return "Stripe’s Instant cash-out limit for Sleepa is still $0. Your balance is still in your wallet. Ask Stripe Support to raise Instant Payouts daily volume for this platform.";
  }
  if (/instant/i.test(message) && /eligib|unsupport|cannot|not.?available|method/i.test(message)) {
    return "This payout method can’t take Instant cash-outs yet. Add a debit card. Your balance is still in your wallet.";
  }
  if (/insufficient.*balance|balance_insufficient/i.test(message)) {
    return "Stripe doesn’t have Instant funds for this cash-out yet. Your balance is still in your wallet.";
  }
  return message;
}

export function pickInstantPayout(
  instantAvailable: Array<{
    currency: string;
    amount: number;
    net_available?: Array<{ amount: number; destination: string }>;
  }>,
  amountCents: number,
  preferredDestination: string | null
): { amount: number; destination: string | null } | null {
  const usd = instantAvailable.find((item) => item.currency === "usd");
  if (!usd) {
    return null;
  }
  const nets = usd.net_available ?? [];
  const net =
    (preferredDestination ? nets.find((item) => item.destination === preferredDestination) : undefined) ??
    nets[0];
  if (net) {
    return { amount: Math.min(amountCents, net.amount), destination: net.destination };
  }
  if (usd.amount <= 0) {
    return null;
  }
  return { amount: Math.min(amountCents, usd.amount), destination: preferredDestination };
}
