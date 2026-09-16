export type User = {
  id: string;
  email: string;
  name: string;
  timezone: string;
  hasPassword: boolean;
};

export type SleepNightRow = {
  day: string;
  score: number | null;
  valid: boolean;
  totalSleepSeconds: number;
  bedtimeStart: string | null;
  bedtimeEnd: string | null;
};

export type SleepSummary = {
  oura: { connected: boolean; mode: string | null };
  appleHealth: { connected: boolean };
  eligible: boolean;
  lastNight: {
    day: string;
    score: number | null;
    totalSleepSeconds: number;
    bedtimeStart: string | null;
    bedtimeEnd: string | null;
  } | null;
  recent: SleepNightRow[];
};

export type GoalKind = "bedtime" | "duration" | "score";

export type ChallengeVisibility = "private" | "public";

export type Challenge = {
  id: string;
  title: string;
  visibility: ChallengeVisibility;
  goalLabel: string;
  goalKinds: GoalKind[];
  stakeCents: number;
  poolCents: number;
  joined: number;
  joinedByMe: boolean;
  nightCount: number;
  startDay: string;
  locksAt: string;
  status: string;
  inviteCode: string | null;
};

export type PublicEvent = {
  id: string;
  title: string;
  stakeCents: number;
  targetDay: string;
  nightCount: number;
  status: string;
  goals: string;
  joined: number;
  poolCents: number;
};

export type MyPot = {
  id: string;
  title: string;
  stakeCents: number;
  targetDay: string;
  nightCount: number;
  status: string;
  goalLabel: string;
};

export type PayoutSetup = {
  payoutsEnabled: boolean;
  identityDue: boolean;
  bankLinked: boolean;
  instantEligible: boolean;
};

export type WalletView = {
  availableCents: number;
  pendingCents: number;
  spentCents: number;
  earnedCents: number;
  withdrawnCents: number;
  payoutsEnabled: boolean;
  identityDue: boolean;
  bankLinked: boolean;
  instantEligible: boolean;
  hasConnectAccount: boolean;
  stripeConfigured: boolean;
  publishableKey: string | null;
  minDepositCents: number;
  maxDepositCents: number;
  minWithdrawCents: number;
  minTransferCents: number;
  minCardTransferCents: number;
  maxTransferCents: number;
  txns: {
    id: string;
    kind: string;
    status: string;
    amountCents: number;
    createdAt: string;
    counterpartyName: string | null;
  }[];
};

export type EventDetail = {
  pot: {
    id: string;
    title: string;
    stakeCents: number;
    targetDay: string;
    nightCount: number;
    status: string;
  };
  goalLabel: string;
  poolCents: number;
  group: { id: string; name: string; kind: string; inviteCode: string | null } | null;
  entries: {
    userId: string;
    name: string;
    payoutCents: number | null;
    finished: boolean;
    nightsHit: number;
    nights: {
      day: string;
      sleepScore: number | null;
      durationSeconds: number | null;
      bedtimeStart: string | null;
      passed: boolean;
      noShow: boolean;
    }[];
  }[];
};