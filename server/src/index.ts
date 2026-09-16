import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { appleAuthConfigured, appleAudiences, env } from "./env.js";
import { HttpError } from "./lib/http.js";
import { authRoutes } from "./routes/auth.js";
import { challengeRoutes } from "./routes/challenges.js";
import { groupRoutes } from "./routes/groups.js";
import { ouraRoutes } from "./routes/oura.js";
import { potRoutes } from "./routes/pots.js";
import { publicRoutes } from "./routes/public.js";
import { sleepRoutes } from "./routes/sleep.js";
import { walletRoutes } from "./routes/wallet.js";
import { ensurePublicGroups } from "./services/groups.js";
import { dropUncreatedPublicEvents, tickPots } from "./services/pots.js";
import { ensureWebhookSubscriptions } from "./oura/webhooks.js";

const app = new Hono();

function corsOrigin(origin: string): string | undefined {
  if (!origin) {
    return origin;
  }
  if (origin === env.CLIENT_URL) {
    return origin;
  }
  if (
    origin.startsWith("http://localhost") ||
    origin.startsWith("http://127.0.0.1") ||
    origin.startsWith("exp://") ||
    origin.startsWith(`${env.MOBILE_APP_SCHEME}://`)
  ) {
    return origin;
  }
  return env.CLIENT_URL;
}

app.use(
  "*",
  cors({
    origin: corsOrigin,
    credentials: true,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  })
);

app.get("/health", (c) => c.json({ ok: true, name: "sleepa" }));
app.route("/auth", authRoutes);
app.route("/oura", ouraRoutes);
app.route("/sleep", sleepRoutes);
app.route("/groups", groupRoutes);
app.route("/challenges", challengeRoutes);
app.route("/pots", potRoutes);
app.route("/public", publicRoutes);
app.route("/wallet", walletRoutes);

app.onError((error, c) => {
  if (error instanceof HttpError) {
    return c.json({ error: error.message, ...error.extra }, error.status as ContentfulStatusCode);
  }
  if (error instanceof Error && error.name === "ZodError") {
    return c.json({ error: "Invalid request" }, 400);
  }
  console.error(error);
  return c.json({ error: error.message || "Server error" }, 500);
});

await ensurePublicGroups();
await dropUncreatedPublicEvents();
ensureWebhookSubscriptions().catch((error) => {
  console.warn("Oura webhook subscribe skipped:", error);
});

setInterval(() => {
  tickPots().catch((error) => console.error("pot tick failed", error));
}, 30_000);

serve({ fetch: app.fetch, hostname: "0.0.0.0", port: env.PORT }, () => {
  console.log(`Sleepa server on http://localhost:${env.PORT}`);
  if (appleAuthConfigured) {
    console.log(`Apple Sign In audience ${appleAudiences.join(", ")}`);
  } else {
    console.log("Apple Sign In off - set APPLE_CLIENT_ID in .env");
  }
});
