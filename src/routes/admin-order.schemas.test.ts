import assert from "node:assert/strict";
import test from "node:test";
import { adminOrderListSchema, updateOrderStatusSchema, updatePaymentStatusSchema, updateOrderTrackingSchema } from "./admin-order.schemas.js";

test("validates admin order filters and date range", () => {
  const valid = adminOrderListSchema.parse({
    search: "NSF-20261202",
    status: "PROCESSING",
    paymentStatus: "PENDING",
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-02T23:59:59.999Z",
  });
  assert.equal(valid.status, "PROCESSING");
  assert.equal(
    adminOrderListSchema.safeParse({
      from: "2026-12-03T00:00:00.000Z",
      to: "2026-12-02T00:00:00.000Z",
    }).success,
    false,
  );
  assert.equal(adminOrderListSchema.safeParse({ status: "IN_TRANSIT" }).success, false);
});

test("accepts supported order and manual payment status changes only", () => {
  assert.equal(updateOrderStatusSchema.safeParse({ status: "SHIPPED", note: "Courier pickup" }).success, true);
  assert.equal(updateOrderStatusSchema.safeParse({ status: "OUT_FOR_DELIVERY" }).success, true);
  assert.equal(updateOrderStatusSchema.safeParse({ status: "IN_TRANSIT" }).success, false);
  assert.equal(updatePaymentStatusSchema.safeParse({ paymentStatus: "PAID" }).success, true);
  assert.equal(updatePaymentStatusSchema.safeParse({ paymentStatus: "REFUNDED" }).success, false);
});

test("validates optional shipment tracking values and safe external URLs", () => {
  assert.equal(updateOrderTrackingSchema.safeParse({ trackingNumber: "NSF12345", estimatedDeliveryDate: "2026-12-10" }).success, true);
  assert.equal(updateOrderTrackingSchema.safeParse({ trackingUrl: "javascript:alert(1)" }).success, false);
  assert.equal(updateOrderTrackingSchema.safeParse({ courierName: "  " }).success, false);
  assert.equal(updateOrderTrackingSchema.safeParse({ estimatedDeliveryDate: "next week" }).success, false);
});
