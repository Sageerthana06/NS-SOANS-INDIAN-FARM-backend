import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  FRONTEND_ORIGIN: z.string().url().optional(),
  CUSTOMER_RESET_MAIL_URL: z.string().url().optional(),
  CUSTOMER_RESET_MAIL_FROM: z.string().email().optional(),
  CUSTOMER_RESET_MAIL_KEY: z.string().min(1).optional(),
  DATABASE_URL: z
    .string()
    .url()
    .refine((value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol)),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD_HASH: z
    .string()
    .regex(/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/)
    .optional(),
}).superRefine((values, context) => {
  if (Boolean(values.ADMIN_EMAIL) !== Boolean(values.ADMIN_PASSWORD_HASH)) {
    context.addIssue({
      code: "custom",
      message: "ADMIN_EMAIL and ADMIN_PASSWORD_HASH must be configured together.",
      path: ["ADMIN_EMAIL"],
    });
  }
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const invalidVariables = [
    ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
  ].join(", ");
  throw new Error(`Invalid environment configuration: ${invalidVariables}`);
}

export const env = result.data;
