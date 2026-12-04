import { readFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client.js";

const priceFile = process.argv[2];
if (!priceFile || !process.env.DATABASE_URL) {
  throw new Error("Provide the catalogue price JSON path and an explicit local DATABASE_URL.");
}

const databaseUrl = new URL(process.env.DATABASE_URL);
if (
  !["postgresql:", "postgres:"].includes(databaseUrl.protocol) ||
  !["127.0.0.1", "localhost", "[::1]"].includes(databaseUrl.hostname) ||
  databaseUrl.searchParams.has("host")
) {
  throw new Error("This repair requires a loopback PostgreSQL database.");
}

const priceFileSchema = z.record(z.string(), z.record(z.string(), z.number().positive().max(1_000_000)));
const approvedPrices = priceFileSchema.parse(JSON.parse(await readFile(priceFile, "utf8")));
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl.href }) });

try {
  const result = await prisma.$transaction(async (transaction) => {
    const activeProducts = { isActive: true, isDeleted: false };
    const products = await transaction.product.findMany({
      where: { id: { in: Object.keys(approvedPrices) }, ...activeProducts },
      select: { id: true, weightOptions: true },
    });
    let updatedProducts = 0;
    let updatedVariants = 0;

    for (const { id, weightOptions } of products) {
      const prices = approvedPrices[id];
      if (!prices || !Array.isArray(weightOptions)) continue;

      let filled = 0;
      const updatedOptions = weightOptions.map((option) => {
        if (
          !option || typeof option !== "object" || Array.isArray(option) ||
          typeof option.weight !== "string" || option.price != null ||
          typeof option.stock !== "number" || !Number.isSafeInteger(option.stock) || option.stock <= 0 ||
          !Object.hasOwn(prices, option.weight)
        ) return option;

        const price = prices[option.weight];
        if (price === undefined) return option;
        filled++;
        return { ...option, price };
      });
      if (!filled) continue;

      // Preserve concurrent inventory and admin changes by requiring the same catalogue row.
      const updated = await transaction.product.updateMany({
        where: { id, ...activeProducts, weightOptions: { equals: weightOptions as Prisma.InputJsonArray } },
        data: { weightOptions: updatedOptions as Prisma.InputJsonArray },
      });
      if (updated.count !== 1) throw new Error(`Product ${id} changed during the repair. Retry using the current catalogue.`);
      updatedProducts++;
      updatedVariants += filled;
    }

    return { updatedProducts, updatedVariants };
  }, { timeout: 30_000 });

  console.log(`Filled ${result.updatedVariants} missing variant prices across ${result.updatedProducts} products.`);
} finally {
  await prisma.$disconnect();
}
