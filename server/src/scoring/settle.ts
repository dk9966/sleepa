export type Balance = {
  userId: string;
  cents: number;
};

export type Transfer = {
  fromUserId: string;
  toUserId: string;
  cents: number;
};

/** Fewest greedy transfers that zero out a zero-sum ledger. */
export function minimizeTransfers(balances: Balance[]): Transfer[] {
  const debtors = balances
    .filter((b) => b.cents < 0)
    .map((b) => ({ userId: b.userId, cents: -b.cents }))
    .sort((a, b) => b.cents - a.cents);
  const creditors = balances
    .filter((b) => b.cents > 0)
    .map((b) => ({ userId: b.userId, cents: b.cents }))
    .sort((a, b) => b.cents - a.cents);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].cents, creditors[j].cents);
    if (pay > 0) {
      transfers.push({
        fromUserId: debtors[i].userId,
        toUserId: creditors[j].userId,
        cents: pay,
      });
    }
    debtors[i].cents -= pay;
    creditors[j].cents -= pay;
    if (debtors[i].cents === 0) {
      i += 1;
    }
    if (creditors[j].cents === 0) {
      j += 1;
    }
  }

  return transfers;
}
