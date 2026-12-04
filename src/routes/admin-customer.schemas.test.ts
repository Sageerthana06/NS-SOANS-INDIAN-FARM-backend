import assert from "node:assert/strict";
import test from "node:test";
import { adminCustomerListSchema, adminCustomerParamsSchema } from "./admin-customer.schemas.js";

test("validates admin customer search, first-order date range, and activity filters", () => {
  assert.equal(adminCustomerListSchema.safeParse({
    search: "customer@example.com",
    activity: "RECENT",
    from: "2026-12-01T00:00:00.000Z",
    to: "2026-12-02T23:59:59.999Z",
  }).success, true);
  assert.equal(adminCustomerListSchema.safeParse({ activity: "INACTIVE" }).success, false);
  assert.equal(adminCustomerListSchema.safeParse({
    from: "2026-12-02T00:00:00.000Z",
    to: "2026-12-01T00:00:00.000Z",
  }).success, false);
  assert.equal(adminCustomerParamsSchema.safeParse({ customerId: "a".repeat(64) }).success, true);
  assert.equal(adminCustomerParamsSchema.safeParse({ customerId: "not-an-id" }).success, false);
});
