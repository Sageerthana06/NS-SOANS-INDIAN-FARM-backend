import fs from "node:fs";
import { prisma } from "../src/config/database.js";

async function main() {
  const products = JSON.parse(
    fs.readFileSync("./products-import-backup.json", "utf8")
  );

  if (products.length !== 124) {
    throw new Error(`Expected 124 products, found ${products.length}`);
  }

  const data = products.map((p: any) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    collection: p.collection,
    collectionName: p.collectionName,
    brandAttribution: p.brandAttribution,
    category: p.category,
    categorySlug: p.categorySlug,
    subcategory: p.subcategory,
    subcategorySlug: p.subcategorySlug,
    price: p.price,
    originalPrice: p.originalPrice,
    discountPercent: p.discountPercent,
    badge: p.badge,
    isBestSeller: p.isBestSeller,
    isFeatured: p.isFeatured,
    isNewArrival: p.isNewArrival,
    isSpecialOffer: p.isSpecialOffer,
    threeModelType: p.threeModelType,
    accentColor: p.accentColor,
    shortDescription: p.shortDescription,
    description: p.description,
    images: p.images,
    weightOptions: p.weightOptions,
    origin: p.origin,
    shelfLife: p.shelfLife,
    storage: p.storage
  }));

  const before = await prisma.product.count();
  console.log("Products before import:", before);

  const result = await prisma.product.createMany({
    data,
    skipDuplicates: true
  });

  const after = await prisma.product.count();

  console.log("New products imported:", result.count);
  console.log("Products after import:", after);
  console.log("Import completed.");
}

main()
  .catch(error => {
    console.error("IMPORT FAILED:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
