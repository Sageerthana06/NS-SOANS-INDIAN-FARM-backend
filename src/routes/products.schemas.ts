import { z } from "zod";

const paginationValue = (maximum: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(maximum));

export const productListQuerySchema = z
  .object({
    page: paginationValue(1_000_000).optional(),
    limit: paginationValue(200).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    search: z.string().trim().min(1).max(100).optional(),
  })
  .strict()
  .transform((query) => ({
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    category: query.category,
    search: query.search,
  }));

export const productIdParamsSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
  })
  .strict();
