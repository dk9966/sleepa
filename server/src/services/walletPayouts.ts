export type RecipientAccount = {
  configuration?: {
    recipient?: {
      capabilities?: {
        stripe_balance?: {
          stripe_transfers?: { status?: string | null };
          payouts?: { status?: string | null };
        };
      };
    };
  };
  requirements?: {
    entries?: Array<{
      status?: string | null;
      restricts_capabilities?: boolean;
    }>;
  };
};

export type PayoutSetup = {
  payoutsEnabled: boolean;
  identityDue: boolean;
  bankLinked: boolean;
};

export function recipientCanReceive(account: RecipientAccount): boolean {
  const transfers = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
  const payouts = account.configuration?.recipient?.capabilities?.stripe_balance?.payouts?.status;
  return transfers === "active" && (payouts === "active" || payouts == null);
}

export function identityRequirementsDue(account: RecipientAccount): boolean {
  if (recipientCanReceive(account)) {
    return false;
  }
  const entries = account.requirements?.entries ?? [];
  if (!entries.length) {
    return true;
  }
  return entries.some(
    (entry) =>
      entry.restricts_capabilities &&
      (entry.status === "currently_due" || entry.status === "past_due" || !entry.status)
  );
}
