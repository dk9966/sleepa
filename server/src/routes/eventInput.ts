import { z } from "zod";

/** Entry fee plus the goals you check. Shared by group events and challenges. */
export const eventInputBody = z.object({
  title: z.string().optional(),
  stakeCents: z.number().int(),
  nightCount: z.number().int().optional(),
  targetDay: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Start night must be a YYYY-MM-DD date")
    .optional(),
  requireScore: z.boolean(),
  minScore: z.number().int().optional(),
  requireDuration: z.boolean(),
  minSleepMinutes: z.number().int().optional(),
  requireBedtime: z.boolean(),
  bedtimeBeforeHour: z.number().int().optional(),
});
