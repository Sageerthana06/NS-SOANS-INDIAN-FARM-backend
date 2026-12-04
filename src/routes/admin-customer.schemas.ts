import { z } from "zod";

export const adminCustomerListSchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
    activity: z.enum(["ALL", "RECENT"]).optional(),
  })
  .strict()
  .refine((query) => !query.from || !query.to || new Date(query.from) <= new Date(query.to), {
    path: ["to"],
    message: "The end date must be on or after the start date.",
  });

export const adminCustomerParamsSchema = z.object({
  customerId: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
