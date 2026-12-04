import { Prisma } from "../generated/prisma/client.js";
import type { Product } from "../generated/prisma/client.js";
import { prisma } from "../config/database.js";
import { ApiError } from "../errors/api-error.js";
import { createAdminProductSchema } from "../routes/admin-product.schemas.js";
import type {
  CreateAdminProductInput,
  UpdateAdminProductInput,
} from "../routes/admin-product.schemas.js";

type ProductFilters = {
  search?: string | undefined;
  category?: string | undefined;
  collection?: "masala" | "organic" | undefined;
  status?: "active" | "inactive" | "all" | undefined;
};

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function minimumPrice(weightOptions: CreateAdminProductInput["weightOptions"]): number | null {
  const prices = weightOptions
    .map((option) => option.price)
    .filter((value): value is number => value !== null);
  return prices.length ? Math.min(...prices) : null;
}

export async function listAdminProducts(filters: ProductFilters): Promise<Product[]> {
  const search = filters.search?.trim();
  return prisma.product.findMany({
    where: {
      isDeleted: false,
      ...(filters.category ? { category: { equals: filters.category, mode: "insensitive" } } : {}),
      ...(filters.collection ? { collection: filters.collection } : {}),
      ...(filters.status === "active" ? { isActive: true } : {}),
      ...(filters.status === "inactive" ? { isActive: false } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { category: { contains: search, mode: "insensitive" } },
              { subcategory: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
              { slug: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ collection: "asc" }, { name: "asc" }],
  });
}

export async function listDeletedAdminProductIds(): Promise<string[]> {
  const rows = await prisma.product.findMany({
    where: { isDeleted: true },
    select: { id: true },
  });
  return rows.map(({ id }) => id);
}

export async function listAdminProductCategories(): Promise<string[]> {
  const rows = await prisma.product.findMany({
    where: { isDeleted: false },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
  });
  return rows.map(({ category }) => category);
}

export async function createAdminProduct(input: CreateAdminProductInput): Promise<Product> {
  const productId = input.id || `${input.collection}-${slugify(input.name)}`;
  const productSlug = input.slug || slugify(input.name);
  const categorySlug = input.categorySlug || slugify(input.category);
  const variants = input.weightOptions as Prisma.InputJsonValue;
  const data = {
    id: productId,
    slug: productSlug,
    name: input.name,
    brand: input.brand || "NS SOANS INDIAN FARM",
    collection: input.collection,
    collectionName: input.collectionName || (input.collection === "masala" ? "Masala Products" : "Farm Products"),
    brandAttribution: input.brandAttribution || "NS SOANS INDIAN FARM",
    category: input.category,
    categorySlug,
    subcategory: input.subcategory || input.category,
    subcategorySlug: input.subcategorySlug || categorySlug,
    price: input.price === undefined ? minimumPrice(input.weightOptions) : input.price,
    originalPrice: input.originalPrice ?? null,
    discountPercent: input.discountPercent ?? 0,
    badge: input.badge || input.category,
    isBestSeller: input.isBestSeller ?? false,
    isFeatured: input.isFeatured ?? false,
    isNewArrival: input.isNewArrival ?? false,
    isSpecialOffer: input.isSpecialOffer ?? false,
    threeModelType: input.threeModelType || "pouch",
    accentColor: input.accentColor || "#1f4d2b",
    shortDescription: input.shortDescription || input.description.slice(0, 250),
    description: input.description,
    images: input.images || [],
    weightOptions: variants,
    origin: input.origin || "Kundapura, Karnataka",
    shelfLife: input.shelfLife || "Refer to product pack",
    storage: input.storage || "Store in a cool, dry place.",
    isActive: input.isActive ?? true,
  };
  return prisma.product.create({ data });
}

export async function updateAdminProduct(
  id: string,
  input: UpdateAdminProductInput,
): Promise<Product> {
  const product = await prisma.product.findFirst({ where: { id, isDeleted: false } });
  if (!product) {
    const newProduct = createAdminProductSchema.safeParse({ ...input, id });
    if (!newProduct.success) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    return createAdminProduct(newProduct.data);
  }

  const { weightOptions, ...scalars } = input;
  const data = Object.fromEntries(Object.entries({
    ...scalars,
    ...(weightOptions ? { weightOptions: weightOptions as Prisma.InputJsonValue } : {}),
    ...(input.category && !input.categorySlug ? { categorySlug: slugify(input.category) } : {}),
  }).filter(([, value]) => value !== undefined)) as Prisma.ProductUpdateInput;
  return prisma.product.update({ where: { id }, data });
}

export async function deleteAdminProduct(id: string, fallback: CreateAdminProductInput): Promise<void> {
  const result = await prisma.product.updateMany({
    where: { id, isDeleted: false },
    data: { isDeleted: true, isActive: false },
  });
  if (result.count === 0) {
    await createAdminProduct({ ...fallback, id, isActive: false });
    await prisma.product.update({ where: { id }, data: { isDeleted: true, isActive: false } });
  }
}

export async function renameAdminProductCategory(
  currentName: string,
  nextName: string,
): Promise<{ updated: number }> {
  if (currentName.toLocaleLowerCase() === nextName.toLocaleLowerCase()) {
    throw new ApiError(400, "CATEGORY_UNCHANGED", "Choose a different category name.");
  }
  const result = await prisma.product.updateMany({
    where: { category: { equals: currentName, mode: "insensitive" }, isDeleted: false },
    data: { category: nextName, categorySlug: slugify(nextName) },
  });
  if (result.count === 0) throw new ApiError(404, "CATEGORY_NOT_FOUND", "Category not found.");
  return { updated: result.count };
}

export async function removeAdminProductCategory(
  category: string,
  replacement: string,
): Promise<{ updated: number }> {
  if (category.toLocaleLowerCase() === replacement.toLocaleLowerCase()) {
    throw new ApiError(400, "CATEGORY_UNCHANGED", "Choose a different replacement category.");
  }
  const result = await prisma.product.updateMany({
    where: { category: { equals: category, mode: "insensitive" }, isDeleted: false },
    data: { category: replacement, categorySlug: slugify(replacement) },
  });
  if (result.count === 0) throw new ApiError(404, "CATEGORY_NOT_FOUND", "Category not found.");
  return { updated: result.count };
}
