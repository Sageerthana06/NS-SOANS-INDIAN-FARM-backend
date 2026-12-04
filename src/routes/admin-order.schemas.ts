import { z } from "zod";

export const orderStatuses = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as const;
export const paymentStatuses = ["PENDING", "PAID", "FAILED", "CANCELLED"] as const;

const orderNumber = z.string().trim().min(20).max(64).regex(/^NSF-[0-9]{8}-[A-Fa-f0-9-]+$/);

export const adminOrderListSchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    status: z.enum(orderStatuses).optional(),
    paymentStatus: z.enum(paymentStatuses).optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
  })
  .strict()
  .refine((query) => !query.from || !query.to || new Date(query.from) <= new Date(query.to), {
    path: ["to"],
    message: "The end date must be on or after the start date.",
  });

export const adminOrderParamsSchema = z.object({ orderNumber }).strict();

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(orderStatuses),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const updatePaymentStatusSchema = z
  .object({
    paymentStatus: z.enum(paymentStatuses),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const updateOrderNoteSchema = z
  .object({ note: z.string().trim().max(2000) })
  .strict();

const optionalTrackingText = z.string().trim().min(1).max(160).nullable().optional();

export const updateOrderTrackingSchema = z
  .object({
    courierName: optionalTrackingText,
    trackingNumber: optionalTrackingText,
    trackingUrl: z
      .string()
      .trim()
      .max(2048)
      .url()
      .refine((value) => {
        try {
          return ["http:", "https:"].includes(new URL(value).protocol);
        } catch {
          return false;
        }
      }, "Tracking URL must use HTTP or HTTPS.")
      .nullable()
      .optional(),
    estimatedDeliveryDate: z.iso.date().nullable().optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine(
    (input) =>
      input.courierName !== undefined ||
      input.trackingNumber !== undefined ||
      input.trackingUrl !== undefined ||
      input.estimatedDeliveryDate !== undefined ||
      input.note !== undefined,
    "At least one tracking field or note is required.",
  );
