import { Hono } from "hono";
import { z } from "zod";
import { requireUser } from "../auth/session.js";
import { joinPublicEvent, listPublicEvents } from "../services/pots.js";

export const publicRoutes = new Hono();

publicRoutes.get("/pots", async (c) => {
  await requireUser(c);
  return c.json(await listPublicEvents());
});

publicRoutes.post("/pots/join", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ eventId: z.string().uuid() }).parse(await c.req.json());
  const pot = await joinPublicEvent(user, body.eventId);
  return c.json({ pot });
});
