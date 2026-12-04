import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Prisma, Product } from "../generated/prisma/client.js";
import { prisma } from "../config/database.js";
import { ApiError } from "../errors/api-error.js";
import type { CreateOrderInput } from "../routes/orders.schemas.js";
import { adjustVariantStock } from "./inventory.service.js";

type PricedItem = {
  productId: string;
  name: string;
  brand: string;
  weight: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
};

export type OrderTotals = {
  subtotalCents: number;
  discountCents: number;
  shippingFeeCents: number;
  totalCents: number;
};

export function calculateOrderTotals(
  items: Array<Pick<PricedItem, "lineTotalCents">>,
  shippingMethod: CreateOrderInput["shippingMethod"],
  couponCode?: CreateOrderInput["couponCode"],
): OrderTotals {
  const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const discountRate = couponCode === "SOANS10" ? 10 : couponCode === "FARM20" ? 20 : couponCode === "FREESHIP" ? 5 : 0;
  const discountCents = Math.round((subtotalCents * discountRate) / 100);
  const discountedSubtotalCents = Math.max(0, subtotalCents - discountCents);
  const shippingFeeCents = shippingMethod === "intl"
    ? 185_000
    : shippingMethod === "express"
      ? 15_000
      : couponCode === "FREESHIP" || discountedSubtotalCents >= 150_000 || subtotalCents === 0
        ? 0
        : 7_000;

  return {
    subtotalCents,
    discountCents,
    shippingFeeCents,
    totalCents: discountedSubtotalCents + shippingFeeCents,
  };
}

function money(cents: number): string {
  return (cents / 100).toFixed(2);
}

function priceInCents(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const price = Number(value);
  if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) return null;
  return Math.round(price * 100);
}

function getVariantPrice(product: Product, weight: string): number | null {
  if (!Array.isArray(product.weightOptions)) return null;
  for (const option of product.weightOptions) {
    if (!option || typeof option !== "object" || Array.isArray(option)) continue;
    const variant = option as Record<string, unknown>;
    if (variant.weight === weight) return priceInCents(variant.price);
  }
  return null;
}

type OrderWithItems = Prisma.OrderGetPayload<{ include: { items: true } }>;
type CustomerOrderWithHistory = Prisma.OrderGetPayload<{
  include: {
    items: true;
    events: true;
  };
}>;
type CustomerOrderLookupArgs = {
  where: { orderNumber: string; customerId: string };
  include: {
    items: { orderBy: { id: "asc" } };
    events: {
      where: { eventType: { in: string[] } };
      orderBy: { createdAt: "asc" };
    };
  };
};
type CustomerOrderLookup = (args: CustomerOrderLookupArgs) => Promise<CustomerOrderWithHistory | null>;
const visibleEventTypes = ["ORDER_CREATED", "ORDER_STATUS_CHANGED", "TRACKING_INFO_UPDATED"];
const customerOrderRelations = {
  items: { orderBy: { id: "asc" } },
  events: {
    where: { eventType: { in: visibleEventTypes } },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.OrderInclude;
const accountCreationWindowMs = 7 * 24 * 60 * 60 * 1000;

function hashOrderAccessToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function createOrderTrackingToken(accessTokenHash: string): string {
  // Derive a read-only tracking credential without including the confirmation token in links.
  return createHmac("sha256", Buffer.from(accessTokenHash, "hex"))
    .update("ns-soans:order-tracking:v1")
    .digest("base64url");
}

function earliestClaimDate(): Date {
  return new Date(Date.now() - accountCreationWindowMs);
}

export function guestOrderClaimWhere(orderNumber: string, accessToken: string): Prisma.OrderWhereInput {
  return { orderNumber, accessTokenHash: hashOrderAccessToken(accessToken), customerId: null, createdAt: { gt: earliestClaimDate() } };
}

function serializeOrder(order: OrderWithItems) {
  const {
    internalNote: _internalNote,
    accessTokenHash: _accessTokenHash,
    customerId: _customerId,
    ...customerOrder
  } = order;
  return {
    ...customerOrder,
    subtotal: Number(order.subtotal.toString()),
    discountAmount: Number(order.discountAmount.toString()),
    shippingFee: Number(order.shippingFee.toString()),
    totalAmount: Number(order.totalAmount.toString()),
    items: order.items.map((item) => ({
      ...item,
      unitPrice: Number(item.unitPrice.toString()),
      lineTotal: Number(item.lineTotal.toString()),
    })),
  };
}

function serializeCustomerOrder(order: CustomerOrderWithHistory) {
  const visibleEvents = order.events
    .filter((event) => visibleEventTypes.includes(event.eventType))
    .map((event) => ({
      id: event.id,
      actor: event.actor === "customer" ? "You" : "NS SOANS team",
      eventType: event.eventType,
      fromValue: event.fromValue,
      toValue: event.toValue,
      note: event.eventType === "TRACKING_INFO_UPDATED" ? event.note : null,
      createdAt: event.createdAt,
    }));
  return { ...serializeOrder(order), events: visibleEvents };
}

async function changeReservedStock(
  transaction: Prisma.TransactionClient,
  products: Product[],
  items: PricedItem[],
  direction: -1 | 1,
): Promise<void> {
  for (const product of products) {
    const productItems = items.filter((item) => item.productId === product.id);
    if (productItems.length === 0) continue;
    await transaction.product.update({
      where: { id: product.id },
      data: {
        weightOptions: adjustVariantStock(
          product.weightOptions,
          productItems,
          direction,
          product.name,
        ),
      },
    });
  }
}

function generateOrderNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `NSF-${date}-${randomUUID().replaceAll("-", "").toUpperCase()}`;
}

export async function createOrder(input: CreateOrderInput, customerId?: string) {
  if (input.paymentMethod !== "COD") {
    throw new ApiError(422, "PAYMENT_METHOD_UNAVAILABLE", "Online payments are not available. Choose Cash on Delivery.");
  }

  const accessToken = randomBytes(32).toString("base64url");
  const accessTokenHash = customerId ? null : hashOrderAccessToken(accessToken);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (transaction) => {
        const productIds = [...new Set(input.items.map((item) => item.productId))];
        const products = await transaction.product.findMany({
          where: { id: { in: productIds }, isActive: true, isDeleted: false },
        });
        const productsById = new Map(products.map((product) => [product.id, product]));
        const pricedItems = input.items.map((item): PricedItem => {
          const product = productsById.get(item.productId);
          const unitPriceCents = product ? getVariantPrice(product, item.weight) : null;
          if (!product || unitPriceCents === null) {
            throw new ApiError(422, "PRODUCT_UNAVAILABLE", "One or more selected products or variants are unavailable.");
          }
          return {
            productId: product.id,
            name: product.name,
            brand: product.brand,
            weight: item.weight,
            quantity: item.quantity,
            unitPriceCents,
            lineTotalCents: unitPriceCents * item.quantity,
          };
        });
        const totals = calculateOrderTotals(pricedItems, input.shippingMethod, input.couponCode);
        await changeReservedStock(transaction, products, pricedItems, -1);
        const order = await transaction.order.create({
          data: {
            orderNumber: generateOrderNumber(),
            status: "PENDING",
            paymentStatus: "PENDING",
            accessTokenHash,
            ...(customerId ? { customerId } : {}),
            paymentMethod: "CASH_ON_DELIVERY",
            email: input.customer.email || null,
            phone: input.customer.phone,
            firstName: input.customer.firstName,
            lastName: input.customer.lastName,
            address: input.address.address,
            city: input.address.city,
            state: input.address.state,
            postalCode: input.address.postalCode,
            country: input.address.country,
            shippingMethod: input.shippingMethod,
            couponCode: input.couponCode ?? null,
            subtotal: money(totals.subtotalCents),
            discountAmount: money(totals.discountCents),
            shippingFee: money(totals.shippingFeeCents),
            totalAmount: money(totals.totalCents),
            items: {
              create: pricedItems.map((item) => ({
                productId: item.productId,
                name: item.name,
                brand: item.brand,
                weight: item.weight,
                quantity: item.quantity,
                unitPrice: money(item.unitPriceCents),
                lineTotal: money(item.lineTotalCents),
              })),
            },
            events: {
              create: {
                actor: "customer",
                eventType: "ORDER_CREATED",
                toValue: "PENDING",
              },
            },
          },
          include: { items: true },
        });
        return {
          ...serializeOrder(order),
          ...(accessTokenHash ? { accessToken, trackingToken: createOrderTrackingToken(accessTokenHash), canCreateAccount: true } : {}),
        };
      }, {
        maxWait: 10000,
        timeout: 20000,
        isolationLevel: "Serializable",
      });
    } catch (error) {
      const isOrderNumberCollision =
        typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
      const isSerializationConflict =
        typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
      if ((!isOrderNumberCollision && !isSerializationConflict) || attempt === 2) throw error;
    }
  }

  throw new ApiError(500, "ORDER_CREATION_FAILED", "The order could not be created. Please try again.");
}

async function findAuthorizedOrder(
  orderNumber: string, accessToken: string, customerId?: string, trackingToken?: string,
) {
  const accessTokenHash = accessToken ? hashOrderAccessToken(accessToken) : null;
  const ownershipChecks: Prisma.OrderWhereInput[] = [
    ...(accessTokenHash ? [{ accessTokenHash }] : []),
    ...(customerId ? [{ customerId }] : []),
  ];

  // The portable credential is verified against the stored hash for this order.
  // It never authorizes reading confirmation details or claiming an order.
  if (trackingToken) {
    const record = await prisma.order.findUnique({ where: { orderNumber }, select: { accessTokenHash: true } });
    if (record?.accessTokenHash) {
      const expected = Buffer.from(createOrderTrackingToken(record.accessTokenHash));
      const received = Buffer.from(trackingToken);
      if (expected.length === received.length && timingSafeEqual(expected, received)) {
        ownershipChecks.push({ accessTokenHash: record.accessTokenHash });
      }
    }
  }

  if (ownershipChecks.length === 0) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  const order = await prisma.order.findFirst({
    where: { orderNumber, OR: ownershipChecks },
    include: customerOrderRelations,
  });
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  return { order, hasPrivateAccess: Boolean(accessTokenHash && order.accessTokenHash === accessTokenHash) };
}

export async function getOrderByNumber(orderNumber: string, accessToken: string, customerId?: string) {
  const { order, hasPrivateAccess } = await findAuthorizedOrder(orderNumber, accessToken, customerId);
  return {
    ...serializeCustomerOrder(order),
    ...(hasPrivateAccess && order.accessTokenHash ? { trackingToken: createOrderTrackingToken(order.accessTokenHash) } : {}),
    canCreateAccount: hasPrivateAccess && !customerId && !order.customerId && order.createdAt > earliestClaimDate(),
  };
}

export async function getOrderTrackingByNumber(
  orderNumber: string, accessToken: string, customerId?: string, trackingToken?: string,
) {
  const { order } = await findAuthorizedOrder(orderNumber, accessToken, customerId, trackingToken);
  const { status, paymentStatus, courierName, trackingNumber, trackingUrl, estimatedDeliveryDate, createdAt, updatedAt, totalAmount, items, events } =
    serializeCustomerOrder(order);
  return { orderNumber, status, paymentStatus, courierName, trackingNumber, trackingUrl, estimatedDeliveryDate, createdAt, updatedAt, totalAmount, items, events };
}

export async function getCustomerOrders(customerId: string) {
  const orders = await prisma.order.findMany({
    where: { customerId },
    include: { items: { orderBy: { id: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  return orders.map(serializeOrder);
}

export async function getCustomerOrderByNumber(
  orderNumber: string,
  customerId: string,
  findOrder: CustomerOrderLookup = async (args) => prisma.order.findFirst(args),
) {
  const order = await findOrder({
    where: { orderNumber, customerId },
    include: customerOrderRelations,
  });
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  return serializeCustomerOrder(order);
}
