import { Hono } from "hono";
import { requireUser } from "../auth/session.js";
import { onSleepSynced } from "../services/pots.js";
import { appleHealthBody, ingestAppleHealthNights } from "../services/appleHealth.js";
import { sleepSummary } from "../services/sleep.js";

export const sleepRoutes = new Hono();

sleepRoutes.get("/summary", async (c) => {
  const user = await requireUser(c);
  return c.json(await sleepSummary(user));
});

sleepRoutes.post("/apple", async (c) => {
  const user = await requireUser(c);
  const body = appleHealthBody.parse(await c.req.json());
  const written = await ingestAppleHealthNights(user.id, body.nights);
  await onSleepSynced(user.id);
  return c.json({ written, summary: await sleepSummary(user) });
});
