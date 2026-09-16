import {
  boolean,
  date,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const groupKindEnum = pgEnum("group_kind", ["private", "public"]);
export const potKindEnum = pgEnum("pot_kind", ["night", "week"]);
export const potStatusEnum = pgEnum("pot_status", ["live", "resolved"]);
export const ouraModeEnum = pgEnum("oura_mode", ["oauth", "demo"]);
export const baselineBucketEnum = pgEnum("baseline_bucket", [
  "under70",
  "70to79",
  "80plus",
]);

export const authProviderEnum = pgEnum("auth_provider", ["apple", "google"]);
export const walletTxnKindEnum = pgEnum("wallet_txn_kind", [
  "deposit",
  "entry",
  "refund",
  "win",
  "withdrawal",
  "transfer_out",
  "transfer_in",
]);
export const walletTxnStatusEnum = pgEnum("wallet_txn_status", [
  "pending",
  "posted",
  "failed",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash"),
  timezone: text("timezone").notNull().default("America/New_York"),
  venmoHandle: text("venmo_handle"),
  cashAppHandle: text("cash_app_handle"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const authIdentities = pgTable(
  "auth_identities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: authProviderEnum("provider").notNull(),
    subject: text("subject").notNull(),
    email: text("email"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("auth_identities_provider_subject").on(table.provider, table.subject)]
);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const ouraConnections = pgTable("oura_connections", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mode: ouraModeEnum("mode").notNull().default("oauth"),
  ouraUserId: text("oura_user_id"),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
});

export const appleHealthConnections = pgTable("apple_health_connections", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sleepNights = pgTable(
  "sleep_nights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    score: integer("score"),
    totalSleepSeconds: integer("total_sleep_seconds").notNull().default(0),
    bedtimeStart: text("bedtime_start"),
    bedtimeEnd: text("bedtime_end"),
    valid: boolean("valid").notNull().default(false),
    ouraDailySleepId: text("oura_daily_sleep_id"),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("sleep_nights_user_day").on(table.userId, table.day)]
);

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  kind: groupKindEnum("kind").notNull().default("private"),
  inviteCode: text("invite_code").unique(),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "set null" }),
  baselineBucket: baselineBucketEnum("baseline_bucket"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    balanceCents: integer("balance_cents").notNull().default(0),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.groupId, table.userId] })]
);

export const pots = pgTable("pots", {
  id: uuid("id").primaryKey().defaultRandom(),
  groupId: uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" }),
  kind: potKindEnum("kind").notNull(),
  title: text("title").notNull().default(""),
  stakeCents: integer("stake_cents").notNull(),
  targetDay: date("target_day").notNull(),
  weekEndDay: date("week_end_day"),
  nightCount: integer("night_count").notNull().default(1),
  requireScore: boolean("require_score").notNull().default(true),
  minScore: integer("min_score").notNull().default(75),
  requireDuration: boolean("require_duration").notNull().default(false),
  minSleepMinutes: integer("min_sleep_minutes").notNull().default(420),
  requireBedtime: boolean("require_bedtime").notNull().default(false),
  bedtimeBeforeHour: integer("bedtime_before_hour").notNull().default(23),
  status: potStatusEnum("status").notNull().default("live"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const potEntries = pgTable(
  "pot_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    potId: uuid("pot_id")
      .notNull()
      .references(() => pots.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lockedBaseline: real("locked_baseline").notNull().default(0),
    payoutCents: integer("payout_cents"),
  },
  (table) => [unique("pot_entries_pot_user").on(table.potId, table.userId)]
);

export const potNights = pgTable(
  "pot_nights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    potEntryId: uuid("pot_entry_id")
      .notNull()
      .references(() => potEntries.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    sleepScore: integer("sleep_score"),
    edge: real("edge"),
    durationSeconds: integer("duration_seconds"),
    bedtimeStart: text("bedtime_start"),
    passed: boolean("passed").notNull().default(false),
    noShow: boolean("no_show").notNull().default(false),
  },
  (table) => [unique("pot_nights_entry_day").on(table.potEntryId, table.day)]
);

export const wallets = pgTable("wallets", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  availableCents: integer("available_cents").notNull().default(0),
  pendingCents: integer("pending_cents").notNull().default(0),
  stripeCustomerId: text("stripe_customer_id"),
  stripeConnectAccountId: text("stripe_connect_account_id"),
  payoutsEnabled: boolean("payouts_enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const walletTxns = pgTable(
  "wallet_txns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: walletTxnKindEnum("kind").notNull(),
    status: walletTxnStatusEnum("status").notNull().default("posted"),
    amountCents: integer("amount_cents").notNull(),
    potId: uuid("pot_id").references(() => pots.id, { onDelete: "set null" }),
    counterpartyUserId: uuid("counterparty_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    stripeChargeId: text("stripe_charge_id"),
    stripeChargeUsedCents: integer("stripe_charge_used_cents").notNull().default(0),
    stripeTransferId: text("stripe_transfer_id"),
    stripePayoutId: text("stripe_payout_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("wallet_txns_payment_intent").on(table.stripePaymentIntentId)]
);

export const ledgerLines = pgTable("ledger_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  groupId: uuid("group_id")
    .notNull()
    .references(() => groups.id, { onDelete: "cascade" }),
  potId: uuid("pot_id")
    .notNull()
    .references(() => pots.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  deltaCents: integer("delta_cents").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type Pot = typeof pots.$inferSelect;
export type PotEntry = typeof potEntries.$inferSelect;
export type PotNight = typeof potNights.$inferSelect;
export type SleepNight = typeof sleepNights.$inferSelect;
export type Wallet = typeof wallets.$inferSelect;
export type WalletTxn = typeof walletTxns.$inferSelect;
