import { Hono } from "hono";
import { z } from "zod";
import { requireUser } from "../auth/session.js";
import {
  createChallenge,
  joinChallengeByCode,
  listChallenges,
} from "../services/challenges.js";
import { eventInputBody } from "./eventInput.js";

export const challengeRoutes = new Hono();

challengeRoutes.get("/", async (c) => {
  const user = await requireUser(c);
  return c.json({ challenges: await listChallenges(user) });
});

challengeRoutes.post("/", async (c) => {
  const user = await requireUser(c);
  const body = eventInputBody
    .extend({
      title: z.string(),
      visibility: z.enum(["private", "public"]),
    })
    .parse(await c.req.json());

  const challenge = await createChallenge({ user, ...body });
  return c.json({ challenge }, 201);
});

challengeRoutes.post("/join", async (c) => {
  const user = await requireUser(c);
  const body = z.object({ inviteCode: z.string() }).parse(await c.req.json());
  const challenge = await joinChallengeByCode(user, body.inviteCode);
  return c.json({ challenge });
});
