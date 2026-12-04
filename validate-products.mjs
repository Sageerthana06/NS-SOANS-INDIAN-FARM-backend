import fs from "node:fs";

const products = JSON.parse(
  fs.readFileSync("./products-import-backup.json", "utf8")
);

const required = [
  "id", "slug", "name", "brand", "collection",
  "collectionName", "brandAttribution", "category",
  "categorySlug", "subcategory", "subcategorySlug",
  "price", "originalPrice", "discountPercent", "badge",
  "isBestSeller", "isFeatured", "isNewArrival",
  "isSpecialOffer", "threeModelType", "accentColor",
  "shortDescription", "description", "images",
  "weightOptions", "origin", "shelfLife", "storage"
];

const ids = products.map(p => p.id);
const slugs = products.map(p => p.slug);

const missing = products.flatMap((p, i) =>
  required.filter(key => !(key in p)).map(key => `Product ${i + 1}: ${key}`)
);

const invalid = products.flatMap((p, i) => {
  const errors = [];
  if (typeof p.id !== "string" || !p.id) errors.push("invalid id");
  if (typeof p.slug !== "string" || !p.slug) errors.push("invalid slug");
  if (typeof p.name !== "string" || !p.name) errors.push("invalid name");
  if (!Array.isArray(p.images)) errors.push("images must be an array");
  if (!Array.isArray(p.weightOptions)) errors.push("weightOptions must be an array");
  if (!Number.isInteger(p.discountPercent)) errors.push("invalid discountPercent");
  for (const key of ["isBestSeller", "isFeatured", "isNewArrival", "isSpecialOffer"]) {
    if (typeof p[key] !== "boolean") errors.push(`invalid ${key}`);
  }
  for (const key of ["price", "originalPrice"]) {
    if (p[key] !== null && (typeof p[key] !== "number" || !Number.isFinite(p[key]))) {
      errors.push(`invalid ${key}`);
    }
  }
  return errors.map(e => `Product ${i + 1}: ${e}`);
});

const duplicates = values => [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];

console.log("Total:", products.length);
console.log("Duplicate IDs:", duplicates(ids));
console.log("Duplicate slugs:", duplicates(slugs));
console.log("Missing fields:", missing);
console.log("Invalid values:", invalid);
console.log("VALIDATION:", products.length === 124 && !missing.length && !invalid.length &&
  !duplicates(ids).length && !duplicates(slugs).length ? "PASSED" : "CHECK REQUIRED");
