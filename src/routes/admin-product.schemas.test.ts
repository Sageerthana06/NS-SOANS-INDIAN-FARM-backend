import assert from "node:assert/strict";
import test from "node:test";
import {
  createAdminProductSchema,
  updateAdminProductSchema,
} from "./admin-product.schemas.js";

const minimalProduct = {
  name: "Farm Chilli Powder",
  collection: "organic",
  category: "Spices",
  description: "A locally sourced chilli powder.",
  weightOptions: [{ weight: "250 Grams", price: 180, stock: 12 }],
};

test("admin product creation accepts a product with a priced, stocked variant", () => {
  const parsed = createAdminProductSchema.parse(minimalProduct);
  assert.equal(parsed.name, minimalProduct.name);
  assert.equal(parsed.weightOptions[0]?.stock, 12);
});

test("admin product schemas reject invalid stock and non-positive variant prices", () => {
  assert.equal(createAdminProductSchema.safeParse({
    ...minimalProduct,
    weightOptions: [{ weight: "250 Grams", price: 180, stock: -1 }],
  }).success, false);
  assert.equal(createAdminProductSchema.safeParse({
    ...minimalProduct,
    weightOptions: [{ weight: "250 Grams", price: 0, stock: 1 }],
  }).success, false);
});

test("admin product updates cannot change product identifiers", () => {
  assert.equal(updateAdminProductSchema.safeParse({ id: "another-product" }).success, false);
  assert.equal(updateAdminProductSchema.safeParse({ isActive: false }).success, true);
});
