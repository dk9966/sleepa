import { Hono } from "hono";
import { DateTime } from "luxon";
import { requireUser } from "../auth/session.js";
import { env, ouraConfigured } from "../env.js";
import { HttpError } from "../lib/http.js";
import { randomToken } from "../lib/crypto.js";
import { authorizeUrl, exchangeCode } from "../oura/client.js";
import { applyWebhookDocument, connectionStatus, saveOuraTokens, syncUserRange } from "../oura/sync.js";
import { verifyOuraSignature } from "../oura/webhooks.js";
import { onSleepSynced } from "../services/pots.js";
import { sleepSummary } from "../services/sleep.js";

export const ouraRoutes = new Hono();

ouraRoutes.get("/status", async (c) => {
  const user = await requireUser(c);
  const status = await connectionStatus(user.id);
  return c.json({ ...status, configured: ouraConfigured });
});

ouraRoutes.get("/connect", async (c) => {
  const user = await requireUser(c);
  if (!ouraConfigured) {
    throw new HttpError(400, "Oura is not configured on this server");
  }
  const mobile = c.req.query("platform") === "mobile";
  const state = `${user.id}.${randomToken(8)}${mobile ? ".mobile" : ""}`;
  return c.redirect(authorizeUrl(state));
});

ouraRoutes.post("/connect-url", async (c) => {
  const user = await requireUser(c);
  if (!ouraConfigured) {
    throw new HttpError(400, "Oura is not configured on this server");
  }
  const state = `${user.id}.${randomToken(8)}.mobile`;
  return c.json({ url: authorizeUrl(state) });
});

ouraRoutes.get("/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state") ?? "";
  const parts = state.split(".");
  const userId = parts[0];
  const mobile = parts[2] === "mobile";
  if (!code || !userId) {
    throw new HttpError(400, "Oura did not return a code");
  }

  const tokens = await exchangeCode(code);
  await saveOuraTokens({
    userId,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresIn: tokens.expires_in,
  });

  const end = DateTime.utc().toISODate()!;
  const start = DateTime.utc().minus({ days: 30 }).toISODate()!;
  await syncUserRange(userId, start, end);
  await onSleepSynced(userId);

  if (mobile) {
    return c.redirect(`${env.MOBILE_APP_SCHEME}://oura/callback?ok=1`);
  }
  return c.redirect(`${env.CLIENT_URL}/app`);
});

ouraRoutes.post("/sync", async (c) => {
  const user = await requireUser(c);
  const end = DateTime.utc().toISODate()!;
  const start = DateTime.utc().minus({ days: 30 }).toISODate()!;
  const written = await syncUserRange(user.id, start, end);
  await onSleepSynced(user.id);
  return c.json({ written, summary: await sleepSummary(user) });
});

ouraRoutes.get("/webhook", async (c) => {
  const token = c.req.query("verification_token");
  const challenge = c.req.query("challenge");
  const expected = env.OURA_WEBHOOK_VERIFY_TOKEN || env.SESSION_SECRET;
  if (token !== expected) {
    return c.json({ error: "Invalid verification token" }, 401);
  }
  return c.json({ challenge });
});

ouraRoutes.post("/webhook", async (c) => {
  const raw = await c.req.text();
  const signature = c.req.header("x-oura-signature") ?? "";
  const timestamp = c.req.header("x-oura-timestamp") ?? "";

  if (env.OURA_CLIENT_SECRET && !verifyOuraSignature(timestamp, raw, signature)) {
    return c.json({ error: "Invalid signature" }, 401);
  }

  const body = JSON.parse(raw) as {
    event_type?: string;
    data_type?: string;
    object_id?: string;
    user_id?: string;
  };

  if (body.user_id && body.object_id && body.data_type && body.event_type !== "delete") {
    const userId = await applyWebhookDocument({
      ouraUserId: body.user_id,
      dataType: body.data_type,
      objectId: body.object_id,
    });
    if (userId) {
      await onSleepSynced(userId);
    }
  }

  return c.json({ ok: true });
});
