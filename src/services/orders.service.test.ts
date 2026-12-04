import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../errors/api-error.js";
import { createOrderSchema } from "../routes/orders.schemas.js";
import { calculateOrderTotals, createOrder, getOrderByNumber } from "./orders.service.js";

const validRequest = createOrderSchema.parse({
  customer: {
    email: "buyer@example.com",
    phone: "+91 98765 43210",
    firstName: "Asha",
    lastName: "Rao",
  },
  address: {
    address: "12 Farm Road",
    city: "Kundapura",
    state: "Karnataka",
    postalCode: "576201",
    country: "IN",
  },
  shippingMethod: "standard",
  paymentMethod: "COD",
  items: [{ productId: "product-1", weight: "250 g", quantity: 2 }],
});

test("validates and normalizes checkout input", () => {
  const parsed = createOrderSchema.parse({ ...validRequest, address: { ...validRequest.address, country: "in" } });
  assert.equal(parsed.address.country, "IN");
  assert.equal(parsed.items[0]?.quantity, 2);
});

test("rejects duplicate variants and invalid shipping combinations", () => {
  const duplicate = { ...validRequest, items: [...validRequest.items, ...validRequest.items] };
  assert.equal(createOrderSchema.safeParse(duplicate).success, false);
  assert.equal(createOrderSchema.safeParse({ ...validRequest, shippingMethod: "intl" }).success, false);
  assert.equal(
    createOrderSchema.safeParse({
      ...validRequest,
      customer: { ...validRequest.customer, phone: "----------" },
    }).success,
    false,
  );
});

test("calculates server-side discounts, shipping and total in cents", () => {
  const items = [{ lineTotalCents: 200_000 }];
  assert.deepEqual(calculateOrderTotals(items, "standard"), {
    subtotalCents: 200_000,
    discountCents: 0,
    shippingFeeCents: 0,
    totalCents: 200_000,
  });
  assert.deepEqual(calculateOrderTotals(items, "express", "SOANS10"), {
    subtotalCents: 200_000,
    discountCents: 20_000,
    shippingFeeCents: 15_000,
    totalCents: 195_000,
  });
  assert.deepEqual(calculateOrderTotals([{ lineTotalCents: 50_000 }], "standard", "FREESHIP"), {
    subtotalCents: 50_000,
    discountCents: 2_500,
    shippingFeeCents: 0,
    totalCents: 47_500,
  });
});

test("refuses online payment methods without contacting a gateway", async () => {
  await assert.rejects(
    createOrder({ ...validRequest, paymentMethod: "CARD" }),
    (error: unknown) => error instanceof ApiError && error.code === "PAYMENT_METHOD_UNAVAILABLE",
  );
});

test("does not read an order without a guest token or authenticated customer", async () => {
  await assert.rejects(
    getOrderByNumber("NSF-20261202-ABCDEF0123456789", ""),
    (error: unknown) => error instanceof ApiError && error.code === "ORDER_NOT_FOUND",
  );
});
