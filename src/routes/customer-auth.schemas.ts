import { Buffer } from "node:buffer";
import { z } from "zod";
import { orderNumberParamsSchema } from "./orders.schemas.js";

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z
  .string()
  .min(12)
  .max(72)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password must not exceed 72 UTF-8 bytes.");

export const customerRegistrationSchema = z
  .object({ email, password, orderNumber: orderNumberParamsSchema.shape.orderNumber.optional() })
  .strict();

export const customerLoginSchema = z
  .object({
    email,
    password: z.string().min(1).max(72).refine((value) => Buffer.byteLength(value, "utf8") <= 72),
    rememberMe: z.boolean().default(true),
  })
  .strict();

export const customerPasswordResetRequestSchema = z.object({ email }).strict();
export const customerPasswordResetSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password,
}).strict();

export type CustomerRegistrationInput = z.infer<typeof customerRegistrationSchema>;
export type CustomerLoginInput = z.infer<typeof customerLoginSchema>;
