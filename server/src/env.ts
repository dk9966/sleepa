import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
config({ path: resolve(rootDir, ".env") });

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(16),
  PORT: z.coerce.number().default(4000),
  CLIENT_URL: z.string().default("http://localhost:3000"),
  MOBILE_APP_SCHEME: z.string().default("sleepa"),
  OURA_CLIENT_ID: z.string().optional().default(""),
  OURA_CLIENT_SECRET: z.string().optional().default(""),
  OURA_REDIRECT_URI: z.string().default("http://localhost:3000/api/oura/callback"),
  OURA_WEBHOOK_URL: z.string().optional().default(""),
  OURA_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(""),
  STRIPE_SECRET_KEY: z.string().optional().default(""),
  STRIPE_PUBLISHABLE_KEY: z.string().optional().default(""),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),
  APPLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
});

export const env = schema.parse({
  DATABASE_URL: process.env.DATABASE_URL ?? "postgres://sleepa:sleepa@localhost:5432/sleepa",
  SESSION_SECRET: process.env.SESSION_SECRET ?? "dev-session-secret-change-me",
  PORT: process.env.PORT,
  CLIENT_URL: process.env.CLIENT_URL,
  MOBILE_APP_SCHEME: process.env.MOBILE_APP_SCHEME,
  OURA_CLIENT_ID: process.env.OURA_CLIENT_ID,
  OURA_CLIENT_SECRET: process.env.OURA_CLIENT_SECRET,
  OURA_REDIRECT_URI: process.env.OURA_REDIRECT_URI,
  OURA_WEBHOOK_URL: process.env.OURA_WEBHOOK_URL,
  OURA_WEBHOOK_VERIFY_TOKEN: process.env.OURA_WEBHOOK_VERIFY_TOKEN,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
  APPLE_CLIENT_ID: process.env.APPLE_CLIENT_ID,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
});

function splitIds(value: string): string[] {
  return value.split(",").map((id) => id.trim()).filter(Boolean);
}

export const ouraConfigured = Boolean(env.OURA_CLIENT_ID && env.OURA_CLIENT_SECRET);
export const stripeConfigured = Boolean(env.STRIPE_SECRET_KEY);
export const appleAudiences = splitIds(env.APPLE_CLIENT_ID);
export const googleAudiences = splitIds(env.GOOGLE_CLIENT_ID);
export const appleAuthConfigured = appleAudiences.length > 0;
export const googleAuthConfigured = googleAudiences.length > 0;
