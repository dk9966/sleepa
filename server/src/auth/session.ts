import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { db } from "../db/index.js";
import { sessions, users, type User } from "../db/schema.js";
import { env } from "../env.js";
import { randomToken } from "../lib/crypto.js";
import { HttpError } from "../lib/http.js";

const COOKIE = "sleepa_session";
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function sessionIdFromRequest(c: Context): string | undefined {
  const header = c.req.header("authorization");
  if (header && header.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    if (token) {
      return token;
    }
  }
  return getCookie(c, COOKIE);
}

export async function createSession(c: Context, userId: string): Promise<string> {
  const id = randomToken();
  await db.insert(sessions).values({
    id,
    userId,
    expiresAt: new Date(Date.now() + THIRTY_DAYS_MS),
  });

  setCookie(c, COOKIE, id, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: THIRTY_DAYS_MS / 1000,
    secure: env.CLIENT_URL.startsWith("https"),
  });

  return id;
}

export async function clearSession(c: Context): Promise<void> {
  const id = sessionIdFromRequest(c);
  if (id) {
    await db.delete(sessions).where(eq(sessions.id, id));
  }
  deleteCookie(c, COOKIE, { path: "/" });
}

export async function userFromRequest(c: Context): Promise<User | null> {
  const id = sessionIdFromRequest(c);
  if (!id) {
    return null;
  }

  const [row] = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .limit(1);

  if (!row || row.expiresAt < new Date()) {
    return null;
  }

  return row.user;
}

export async function requireUser(c: Context): Promise<User> {
  const user = await userFromRequest(c);
  if (!user) {
    throw new HttpError(401, "Sign in first");
  }
  return user;
}

export function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    timezone: user.timezone,
    hasPassword: Boolean(user.passwordHash),
    venmoHandle: user.venmoHandle,
    cashAppHandle: user.cashAppHandle,
  };
}
