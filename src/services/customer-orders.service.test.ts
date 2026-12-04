import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../errors/api-error.js";
import { getCustomerOrderByNumber } from "./orders.service.js";

test("customer order detail lookup scopes the database query to the authenticated owner", async () => {
  await assert.rejects(
    getCustomerOrderByNumber(
      "NSF-20261202-ABCDEF0123456789",
      "customer-a",
      async (args) => {
        assert.equal(args.where.orderNumber, "NSF-20261202-ABCDEF0123456789");
        assert.equal(args.where.customerId, "customer-a");
        return null;
      },
    ),
    (error: unknown) => error instanceof ApiError && error.code === "ORDER_NOT_FOUND",
  );
});
