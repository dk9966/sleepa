import { and, eq } from "drizzle-orm";
import * as jose from "jose";
import { db } from "../db/index.js";
import { authIdentities, users, type User } from "../db/schema.js";
import { appleAudiences, googleAudiences } from "../env.js";
import { HttpError } from "../lib/http.js";
import { ensureWallet } from "../services/wallet.js";
import { fallbackEmail, type AuthProvider } from "./identity.js";

export type { AuthProvider } from "./identity.js";
export { fallbackEmail } from "./identity.js";

const appleJwks = jose.createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));
const googleJwks = jose.createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function peekJwt(token: string) {
  try {
    return jose.decodeJwt(token);
  } catch {
    return undefined;
  }
}

export function appleAudienceMismatch(tokenAud: unknown, expected: string[]): string | undefined {
  if (tokenAud == null || expected.length === 0) {
    return undefined;
  }
  const received = (Array.isArray(tokenAud) ? tokenAud : [tokenAud]).map(String);
  if (received.some((aud) => expected.includes(aud))) {
    return undefined;
  }
  return `Invalid Apple token (issued for ${received.join(", ")}, expected ${expected.join(" or ")})`;
}

export async function verifyAppleIdentityToken(identityToken: string) {
  if (!appleAudiences.length) {
    throw new HttpError(400, "Apple login is not configured");
  }
  const token = identityToken.trim();
  try {
    const { payload } = await jose.jwtVerify(token, appleJwks, {
      issuer: "https://appleid.apple.com",
      audience: appleAudiences,
      clockTolerance: 60,
    });
    if (!payload.sub) {
      throw new HttpError(401, "Invalid Apple token");
    }
    return {
      subject: payload.sub,
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : undefined,
    };
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    const claims = peekJwt(token);
    const mismatch = appleAudienceMismatch(claims?.aud, appleAudiences);
    console.error("Apple identity token verify failed", {
      reason: error instanceof Error ? error.message : error,
      tokenAud: claims?.aud,
      expectedAud: appleAudiences,
      iss: claims?.iss,
    });
    if (mismatch) {
      throw new HttpError(401, mismatch);
    }
    throw new HttpError(401, "Invalid Apple token");
  }
}

export async function verifyGoogleIdToken(idToken: string) {
  if (!googleAudiences.length) {
    throw new HttpError(400, "Google login is not configured");
  }
  try {
    const { payload } = await jose.jwtVerify(idToken, googleJwks, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: googleAudiences,
    });
    if (!payload.sub) {
      throw new HttpError(401, "Invalid Google token");
    }
    return {
      subject: payload.sub,
      email: typeof payload.email === "string" ? payload.email.toLowerCase() : undefined,
      name: typeof payload.name === "string" ? payload.name : undefined,
    };
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw new HttpError(401, "Invalid Google token");
  }
}

export async function findOrCreateOAuthUser(options: {
  provider: AuthProvider;
  subject: string;
  email?: string;
  name?: string;
  timezone?: string;
}): Promise<User> {
  const [identity] = await db
    .select()
    .from(authIdentities)
    .where(
      and(eq(authIdentities.provider, options.provider), eq(authIdentities.subject, options.subject))
    )
    .limit(1);

  if (identity) {
    const [user] = await db.select().from(users).where(eq(users.id, identity.userId)).limit(1);
    if (!user) {
      throw new HttpError(401, "Account is missing");
    }
    return user;
  }

  const email = options.email?.toLowerCase().trim();
  let user: User | undefined;
  if (email) {
    const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    user = existing;
  }

  if (!user) {
    const [created] = await db
      .insert(users)
      .values({
        email: email || fallbackEmail(options.provider, options.subject),
        name: (options.name ?? "").trim() || "Sleepa user",
        passwordHash: null,
        timezone: options.timezone || "America/New_York",
      })
      .returning();
    user = created;
    await ensureWallet(user.id);
  }

  await db.insert(authIdentities).values({
    userId: user.id,
    provider: options.provider,
    subject: options.subject,
    email: email ?? null,
  });

  return user;
}
