import type { Request, Response } from "express";
import { z } from "zod";
import type { Product } from "../generated/prisma/client.js";
import { prisma } from "../config/database.js";
import { productIdParamsSchema, productListQuerySchema } from "../routes/products.schemas.js";

const productVariantSchema = z
  .object({
    weight: z.string().trim().min(1).max(100),
  })
  .passthrough();

function positivePrice(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }

  const price = Number(value);
  return Number.isFinite(price) && price > 0 ? price : null;
}

export function serializeProduct(product: Product) {
  const productPrice = positivePrice(product.price?.toString());
  const originalPrice = positivePrice(product.originalPrice?.toString());
  const parsedVariants = z.array(z.unknown()).safeParse(product.weightOptions);
  const weightOptions = parsedVariants.success
    ? parsedVariants.data.flatMap((variant) => {
        const parsedVariant = productVariantSchema.safeParse(variant);
        if (!parsedVariant.success) {
          return [];
        }

        const price = positivePrice(parsedVariant.data.price);
        return [
          {
            ...parsedVariant.data,
            price,
            isPurchasable: price !== null,
          },
        ];
      })
    : [];

  return {
    ...product,
    price: productPrice,
    originalPrice,
    weightOptions,
    isPurchasable: weightOptions.some((variant) => variant.isPurchasable),
  };
}

export async function listProducts(request: Request, response: Response): Promise<void> {
  const query = productListQuerySchema.parse(request.query);
  const where = {
    isActive: true,
    isDeleted: false,
    ...(query.category
      ? {
          OR: [
            { category: { equals: query.category, mode: "insensitive" as const } },
            { categorySlug: { equals: query.category, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(query.search
      ? {
          AND: [
            {
              OR: [
                { name: { contains: query.search, mode: "insensitive" as const } },
                { brand: { contains: query.search, mode: "insensitive" as const } },
                { category: { contains: query.search, mode: "insensitive" as const } },
                { subcategory: { contains: query.search, mode: "insensitive" as const } },
                { shortDescription: { contains: query.search, mode: "insensitive" as const } },
                { description: { contains: query.search, mode: "insensitive" as const } },
                { slug: { contains: query.search, mode: "insensitive" as const } },
              ],
            },
          ],
        }
      : {}),
  };
  const skip = (query.page - 1) * query.limit;

  const [products, total, hiddenProducts] = await Promise.all([
    prisma.product.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { id: "asc" },
    }),
    prisma.product.count({ where }),
    prisma.product.findMany({
      where: { OR: [{ isActive: false }, { isDeleted: true }] },
      select: { id: true },
    }),
  ]);

  response.status(200).json({
    data: products.map(serializeProduct),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
    hiddenProductIds: hiddenProducts.map(({ id }) => id),
  });
}

export async function getProductById(request: Request, response: Response): Promise<void> {
  const { id } = productIdParamsSchema.parse(request.params);
  const product = await prisma.product.findFirst({ where: { id, isActive: true, isDeleted: false } });

  if (!product) {
    response.status(404).json({
      error: {
        code: "PRODUCT_NOT_FOUND",
        message: "Product not found.",
      },
    });
    return;
  }

  response.status(200).json({ data: serializeProduct(product) });
}
