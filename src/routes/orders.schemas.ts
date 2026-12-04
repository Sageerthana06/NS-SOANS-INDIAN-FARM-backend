import { z } from "zod";

const cleanText = (maximum: number) => z.string().trim().min(1).max(maximum);

export const createOrderSchema = z
  .object({
    customer: z
      .object({
        email: z.string().trim().email().max(254).or(z.literal("")).optional(),
        phone: z
          .string()
          .trim()
          .min(7)
          .max(25)
          .regex(/^\+?[\d\s().-]+$/)
          .refine((value) => {
            const digitCount = value.replace(/\D/g, "").length;
            return digitCount >= 7 && digitCount <= 15;
          }),
        firstName: cleanText(80),
        lastName: z.string().trim().max(80).default(""),
      })
      .strict(),
    address: z
      .object({
        address: cleanText(240),
        city: cleanText(100),
        state: cleanText(100),
        postalCode: cleanText(20),
        country: z.string().trim().length(2).regex(/^[A-Za-z]{2}$/).transform((value) => value.toUpperCase()),
      })
      .strict(),
    shippingMethod: z.enum(["standard", "express", "intl"]),
    paymentMethod: z.enum(["COD", "UPI", "CARD", "NETBANKING"]),
    couponCode: z.enum(["SOANS10", "FARM20", "FREESHIP"]).optional(),
    items: z
      .array(
        z
          .object({
            productId: z.string().trim().min(1).max(128),
            weight: cleanText(100),
            quantity: z.number().int().min(1).max(99),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict()
  .superRefine((order, context) => {
    const items = new Set<string>();
    order.items.forEach((item, index) => {
      const key = `${item.productId}\u0000${item.weight}`;
      if (items.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["items", index],
          message: "Duplicate product variant.",
        });
      }
      items.add(key);
    });

    if (order.address.country === "IN" && order.shippingMethod === "intl") {
      context.addIssue({ code: "custom", path: ["shippingMethod"], message: "Invalid shipping method." });
    }
    if (order.address.country !== "IN" && order.shippingMethod !== "intl") {
      context.addIssue({ code: "custom", path: ["shippingMethod"], message: "Invalid shipping method." });
    }
  });

export const orderNumberParamsSchema = z
  .object({
    orderNumber: z.string().trim().min(20).max(64).regex(/^NSF-[0-9]{8}-[A-Fa-f0-9-]+$/),
  })
  .strict();

export const orderAccessTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{40,128}$/);
export const orderTrackingTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
