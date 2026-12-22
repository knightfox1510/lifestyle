import { z } from "zod";

/** The coach's note on a month of body recomposition. */
export const bodyRecapSchema = z.object({
  summary: z.string().max(400),
  went_well: z.array(z.string().max(200)).max(3),
  next_month: z.array(z.string().max(200)).max(3),
});
export type BodyRecapNote = z.infer<typeof bodyRecapSchema>;
