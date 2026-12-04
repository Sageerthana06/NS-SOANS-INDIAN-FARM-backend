import { ApiError } from "../errors/api-error.js";
import type { Prisma } from "../generated/prisma/client.js";

type InventoryChange = { weight: string; quantity: number };

export function adjustVariantStock(
  weightOptions: Prisma.JsonValue,
  changes: InventoryChange[],
  direction: -1 | 1,
  productName: string,
): Prisma.InputJsonValue {
  if (!Array.isArray(weightOptions)) {
    throw new ApiError(409, "STOCK_UNAVAILABLE", "Stock information is unavailable for one or more selected variants.");
  }
  const quantityByWeight = new Map<string, number>();
  for (const change of changes) {
    quantityByWeight.set(change.weight, (quantityByWeight.get(change.weight) || 0) + change.quantity);
  }
  const updatedWeights = new Set<string>();
  const updated = weightOptions.map((option) => {
    if (!option || typeof option !== "object" || Array.isArray(option)) return option;
    const variant = option as Record<string, unknown>;
    const quantity = quantityByWeight.get(String(variant.weight)) || 0;
    if (!quantity) return option;
    updatedWeights.add(String(variant.weight));
    if (!Number.isInteger(variant.stock) || Number(variant.stock) < 0) {
      throw new ApiError(409, "STOCK_UNAVAILABLE", "Stock information is unavailable for one or more selected variants.");
    }
    const nextStock = Number(variant.stock) + direction * quantity;
    if (!Number.isSafeInteger(nextStock) || nextStock < 0) {
      throw new ApiError(409, "INSUFFICIENT_STOCK", `Only ${variant.stock} units of ${productName} (${String(variant.weight)}) are available.`);
    }
    return { ...variant, stock: nextStock };
  });
  if ([...quantityByWeight.keys()].some((weight) => !updatedWeights.has(weight))) {
    throw new ApiError(409, "STOCK_UNAVAILABLE", `Stock information is unavailable for ${productName}.`);
  }
  return updated as Prisma.InputJsonValue;
}

export function isAllowedOrderStatusTransition(from: string, to: string): boolean {
  const transitions: Record<string, string[]> = {
    PENDING: ["CONFIRMED", "CANCELLED"],
    CONFIRMED: ["PROCESSING", "CANCELLED"],
    PROCESSING: ["SHIPPED", "CANCELLED"],
    SHIPPED: ["OUT_FOR_DELIVERY"],
    OUT_FOR_DELIVERY: ["DELIVERED"],
    DELIVERED: [],
    CANCELLED: [],
  };
  return transitions[from]?.includes(to) ?? false;
}
