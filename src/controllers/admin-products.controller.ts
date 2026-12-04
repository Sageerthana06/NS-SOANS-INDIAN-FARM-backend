import type { Request, Response } from "express";
import { serializeProduct } from "./products.controller.js";
import {
  adminCategoryParamsSchema,
  adminProductIdParamsSchema,
  adminProductListSchema,
  createAdminProductSchema,
  removeAdminCategorySchema,
  renameAdminCategorySchema,
  updateAdminProductSchema,
} from "../routes/admin-product.schemas.js";
import {
  createAdminProduct,
  deleteAdminProduct,
  listAdminProductCategories,
  listDeletedAdminProductIds,
  listAdminProducts,
  removeAdminProductCategory,
  renameAdminProductCategory,
  updateAdminProduct,
} from "../services/admin-products.service.js";

export async function listProductsForAdmin(request: Request, response: Response): Promise<void> {
  const filters = adminProductListSchema.parse(request.query);
  const [products, deletedProductIds] = await Promise.all([
    listAdminProducts(filters),
    listDeletedAdminProductIds(),
  ]);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: { products: products.map(serializeProduct), deletedProductIds } });
}

export async function listProductCategoriesForAdmin(_request: Request, response: Response): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: await listAdminProductCategories() });
}

export async function createProductForAdmin(request: Request, response: Response): Promise<void> {
  const input = createAdminProductSchema.parse(request.body);
  const product = await createAdminProduct(input);
  response.status(201).json({ data: serializeProduct(product) });
}

export async function updateProductForAdmin(request: Request, response: Response): Promise<void> {
  const { id } = adminProductIdParamsSchema.parse(request.params);
  const input = updateAdminProductSchema.parse(request.body);
  const product = await updateAdminProduct(id, input);
  response.status(200).json({ data: serializeProduct(product) });
}

export async function deleteProductForAdmin(request: Request, response: Response): Promise<void> {
  const { id } = adminProductIdParamsSchema.parse(request.params);
  const fallback = createAdminProductSchema.parse(request.body);
  await deleteAdminProduct(id, fallback);
  response.status(200).json({ data: { id, deleted: true } });
}

export async function renameProductCategoryForAdmin(request: Request, response: Response): Promise<void> {
  const { category } = adminCategoryParamsSchema.parse(request.params);
  const { name } = renameAdminCategorySchema.parse(request.body);
  response.status(200).json({ data: await renameAdminProductCategory(category, name) });
}

export async function removeProductCategoryForAdmin(request: Request, response: Response): Promise<void> {
  const { category } = adminCategoryParamsSchema.parse(request.params);
  const { replacement } = removeAdminCategorySchema.parse(request.body);
  response.status(200).json({ data: await removeAdminProductCategory(category, replacement) });
}
