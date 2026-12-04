import { z } from "zod";

const productId = z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const slug = z.string().trim().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = (maximum: number) => z.string().trim().min(1).max(maximum);
const price = z.number().finite().positive().nullable();
const weightOption = z
  .object({
    weight: text(100),
    price,
    stock: z.number().int().min(0).optional(),
  })
  .passthrough();

const productFields = {
  slug,
  name: text(200),
  brand: text(160),
  collection: z.enum(["masala", "organic"]),
  collectionName: text(160),
  brandAttribution: text(160),
  category: text(100),
  categorySlug: slug,
  subcategory: text(100),
  subcategorySlug: slug,
  price,
  originalPrice: price,
  discountPercent: z.number().int().min(0).max(100),
  badge: text(100),
  isBestSeller: z.boolean(),
  isFeatured: z.boolean(),
  isNewArrival: z.boolean(),
  isSpecialOffer: z.boolean(),
  threeModelType: text(80),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  shortDescription: z.string().trim().max(500),
  description: text(12000),
  images: z.array(z.string().trim().min(1).max(5_000_000)).max(8),
  weightOptions: z.array(weightOption).max(100),
  origin: text(240),
  shelfLife: text(160),
  storage: text(500),
  isActive: z.boolean(),
};

const createFields = {
  name: productFields.name,
  collection: productFields.collection,
  category: productFields.category,
  description: productFields.description,
  weightOptions: productFields.weightOptions,
  id: productId.optional(),
  slug: productFields.slug.optional(),
  brand: productFields.brand.optional(),
  collectionName: productFields.collectionName.optional(),
  brandAttribution: productFields.brandAttribution.optional(),
  categorySlug: productFields.categorySlug.optional(),
  subcategory: productFields.subcategory.optional(),
  subcategorySlug: productFields.subcategorySlug.optional(),
  price: productFields.price.optional(),
  originalPrice: productFields.originalPrice.optional(),
  discountPercent: productFields.discountPercent.optional(),
  badge: productFields.badge.optional(),
  isBestSeller: productFields.isBestSeller.optional(),
  isFeatured: productFields.isFeatured.optional(),
  isNewArrival: productFields.isNewArrival.optional(),
  isSpecialOffer: productFields.isSpecialOffer.optional(),
  threeModelType: productFields.threeModelType.optional(),
  accentColor: productFields.accentColor.optional(),
  shortDescription: productFields.shortDescription.optional(),
  images: productFields.images.optional(),
  origin: productFields.origin.optional(),
  shelfLife: productFields.shelfLife.optional(),
  storage: productFields.storage.optional(),
  isActive: productFields.isActive.optional(),
};

export const adminProductListSchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    category: z.string().trim().max(100).optional(),
    collection: z.enum(["masala", "organic"]).optional(),
    status: z.enum(["active", "inactive", "all"]).optional(),
  })
  .strict();

export const createAdminProductSchema = z.object(createFields).strict();
export const updateAdminProductSchema = z
  .object(productFields)
  .partial()
  .strict();

export const adminProductIdParamsSchema = z.object({ id: productId }).strict();
export const adminCategoryParamsSchema = z
  .object({ category: text(100) })
  .strict();
export const renameAdminCategorySchema = z.object({ name: text(100) }).strict();
export const removeAdminCategorySchema = z.object({ replacement: text(100) }).strict();

export type CreateAdminProductInput = z.infer<typeof createAdminProductSchema>;
export type UpdateAdminProductInput = z.infer<typeof updateAdminProductSchema>;
