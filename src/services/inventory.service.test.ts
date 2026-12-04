import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../errors/api-error.js";
import { adjustVariantStock, isAllowedOrderStatusTransition } from "./inventory.service.js";

test("reserves and restores stock against the selected weight variant", () => {
  const variants = [
    { weight: "250 g", price: 100, stock: 5 },
    { weight: "500 g", price: 180, stock: 2 },
  ];
  const reserved = adjustVariantStock(variants, [{ weight: "250 g", quantity: 3 }], -1, "Masala");
  assert.deepEqual(reserved, [
    { weight: "250 g", price: 100, stock: 2 },
    { weight: "500 g", price: 180, stock: 2 },
  ]);
  assert.deepEqual(adjustVariantStock(reserved, [{ weight: "250 g", quantity: 3 }], 1, "Masala"), variants);
});

test("rejects unavailable, missing, or invalid stock without mutating inventory", () => {
  const variants = [{ weight: "250 g", stock: 1 }];
  assert.throws(
    () => adjustVariantStock(variants, [{ weight: "250 g", quantity: 2 }], -1, "Masala"),
    (error: unknown) => error instanceof ApiError && error.code === "INSUFFICIENT_STOCK",
  );
  assert.throws(
    () => adjustVariantStock([{ weight: "250 g" }], [{ weight: "250 g", quantity: 1 }], -1, "Masala"),
    (error: unknown) => error instanceof ApiError && error.code === "STOCK_UNAVAILABLE",
  );
  assert.throws(
    () => adjustVariantStock(variants, [{ weight: "1 kg", quantity: 1 }], -1, "Masala"),
    (error: unknown) => error instanceof ApiError && error.code === "STOCK_UNAVAILABLE",
  );
  assert.equal(variants[0]?.stock, 1);
});

test("permits forward order progress and cancellation but not terminal-state reuse", () => {
  assert.equal(isAllowedOrderStatusTransition("PENDING", "CONFIRMED"), true);
  assert.equal(isAllowedOrderStatusTransition("SHIPPED", "OUT_FOR_DELIVERY"), true);
  assert.equal(isAllowedOrderStatusTransition("OUT_FOR_DELIVERY", "DELIVERED"), true);
  assert.equal(isAllowedOrderStatusTransition("SHIPPED", "DELIVERED"), false);
  assert.equal(isAllowedOrderStatusTransition("PROCESSING", "CANCELLED"), true);
  assert.equal(isAllowedOrderStatusTransition("SHIPPED", "CANCELLED"), false);
  assert.equal(isAllowedOrderStatusTransition("DELIVERED", "CANCELLED"), false);
  assert.equal(isAllowedOrderStatusTransition("CANCELLED", "PENDING"), false);
});
