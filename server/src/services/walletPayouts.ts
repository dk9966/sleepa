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
  instantEligible: boolean;
};

const PROFILE_FIELDS = new Set([
  "business_profile.url",
  "individual.first_name",
  "individual.last_name",
  "individual.email",
  "tos_acceptance.date",
  "tos_acceptance.ip",
  "tos_acceptance.service_agreement",
]);

export function splitDisplayName(name: string, email: string) {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (!cleaned) {
    const local = email.split("@")[0]?.trim() || "Member";
    return { firstName: local, lastName: local };
  }
  const parts = cleaned.split(" ");
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: parts[0] };
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export function profileFieldsDue(fields: string[]) {
  return fields.some((field) => PROFILE_FIELDS.has(field));
}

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
