import { Hono } from "hono";
import { z } from "zod";
import { requireUser } from "../auth/session.js";
import {
  createPrivateGroup,
  groupDetail,
  joinGroupByCode,
  listMyGroups,
  markSettled,
  settleUp,
} from "../services/groups.js";
import { createEvent } from "../services/pots.js";
import { eventInputBody } from "./eventInput.js";

export const groupRoutes = new Hono();

groupRoutes.get("/", async (c) => {
  const user = await requireUser(c);
  return c.json({ groups: await listMyGroups(user.id) });
});

groupRoutes.post("/", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ name: z.string() }).parse(await c.req.json());
  const group = await createPrivateGroup(user, body.name);
  return c.json({ group }, 201);
});

groupRoutes.post("/join", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ inviteCode: z.string() }).parse(await c.req.json());
  const group = await joinGroupByCode(user, body.inviteCode);
  return c.json({ group });
});

groupRoutes.get("/:id", async (c) => {
  const user = await requireUser(c);
  return c.json(await groupDetail(c.req.param("id"), user.id));
});

groupRoutes.get("/:id/settle", async (c) => {
  const user = await requireUser(c);
  return c.json(await settleUp(c.req.param("id"), user.id));
});

groupRoutes.post("/:id/settle/zero", async (c) => {
  const user = await requireUser(c);
  await markSettled(c.req.param("id"), user.id);
  return c.json({ ok: true });
});

groupRoutes.post("/:id/pots", async (c) => {
  const user = await requireUser(c);
  const body = eventInputBody.parse(await c.req.json());

  const pot = await createEvent({
    user,
    groupId: c.req.param("id"),
    ...body,
  });

  return c.json({ pot }, 201);
});
