import { Hono } from "hono";
import { requireUser } from "../auth/session.js";
import { joinEvent, listMyPots, potDetail, tryResolvePot } from "../services/pots.js";

export const potRoutes = new Hono();

potRoutes.get("/mine", async (c) => {
  const user = await requireUser(c);
  return c.json(await listMyPots(user.id));
});

potRoutes.get("/:id", async (c) => {
  const user = await requireUser(c);
  return c.json(await potDetail(c.req.param("id"), user.id));
});

potRoutes.post("/:id/join", async (c) => {
  const user = await requireUser(c);
  await joinEvent(user, c.req.param("id"));
  return c.json(await potDetail(c.req.param("id"), user.id));
});

potRoutes.post("/:id/resolve", async (c) => {
  const user = await requireUser(c);
  await potDetail(c.req.param("id"), user.id);
  const resolved = await tryResolvePot(c.req.param("id"));
  return c.json({ resolved, ...(await potDetail(c.req.param("id"), user.id)) });
});
