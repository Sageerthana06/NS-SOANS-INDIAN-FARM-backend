import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/database.js";
import { ApiError } from "../errors/api-error.js";
import { adjustVariantStock, isAllowedOrderStatusTransition } from "./inventory.service.js";
import type {
  adminOrderListSchema,
  updateOrderNoteSchema,
  updateOrderStatusSchema,
  updatePaymentStatusSchema,
  updateOrderTrackingSchema,
} from "../routes/admin-order.schemas.js";
import type { z } from "zod";

type OrderListQuery = z.infer<typeof adminOrderListSchema>;
type OrderStatusUpdate = z.infer<typeof updateOrderStatusSchema>;
type PaymentStatusUpdate = z.infer<typeof updatePaymentStatusSchema>;
type OrderNoteUpdate = z.infer<typeof updateOrderNoteSchema>;
type OrderTrackingUpdate = z.infer<typeof updateOrderTrackingSchema>;

function hasPrismaErrorCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function serializeOrder<T extends {
  items: Array<Record<string, unknown>>;
  subtotal: unknown;
  discountAmount: unknown;
  shippingFee: unknown;
  totalAmount: unknown;
  internalNote?: string | null;
  accessTokenHash?: string | null;
}>(order: T) {
  const { internalNote, accessTokenHash: _accessTokenHash, ...publicFields } = order;
  return {
    ...publicFields,
    subtotal: Number(String(order.subtotal)),
    discountAmount: Number(String(order.discountAmount)),
    shippingFee: Number(String(order.shippingFee)),
    totalAmount: Number(String(order.totalAmount)),
    internalNote,
    items: order.items.map((item) => ({
      ...item,
      unitPrice: Number(String(item.unitPrice)),
      lineTotal: Number(String(item.lineTotal)),
    })),
  };
}

function serializeAdminOrder(order: Prisma.OrderGetPayload<{ include: { items: true; events: true } }>) {
  return {
    ...serializeOrder(order),
    events: order.events,
  };
}

async function loadAdminOrder(
  client: Prisma.TransactionClient | typeof prisma,
  orderNumber: string,
) {
  const order = await client.order.findUnique({
    where: { orderNumber },
    include: {
      items: { orderBy: { id: "asc" } },
      events: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  return serializeAdminOrder(order);
}

export async function listAdminOrders(query: OrderListQuery) {
  const search = query.search?.trim();
  const orders = await prisma.order.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: "insensitive" } },
              { firstName: { contains: search, mode: "insensitive" } },
              { lastName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { phone: { contains: search } },
            ],
          }
        : {}),
    },
    include: { items: { orderBy: { id: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  return orders.map(serializeOrder);
}

export async function getAdminOrderStats() {
  const grouped = await prisma.order.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const counts = new Map(grouped.map((entry) => [entry.status, entry._count._all]));
  return {
    totalOrders: grouped.reduce((sum, entry) => sum + entry._count._all, 0),
    pendingOrders: counts.get("PENDING") || 0,
    confirmedOrders: counts.get("CONFIRMED") || 0,
    processingOrders: counts.get("PROCESSING") || 0,
    shippedOrders: counts.get("SHIPPED") || 0,
    outForDeliveryOrders: counts.get("OUT_FOR_DELIVERY") || 0,
    deliveredOrders: counts.get("DELIVERED") || 0,
    cancelledOrders: counts.get("CANCELLED") || 0,
  };
}

export async function getAdminOrder(orderNumber: string) {
  return loadAdminOrder(prisma, orderNumber);
}

export async function updateAdminOrderStatus(orderNumber: string, input: OrderStatusUpdate, actor: string) {
  try {
    return await prisma.$transaction(async (transaction) => {
    const order = await transaction.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (order.status === input.status) return loadAdminOrder(transaction, orderNumber);
    if (!isAllowedOrderStatusTransition(order.status, input.status)) {
      throw new ApiError(409, "INVALID_ORDER_TRANSITION", `Order cannot move from ${order.status} to ${input.status}.`);
    }

    const updatedCount = await transaction.order.updateMany({
      where: {
        id: order.id,
        status: order.status,
        ...(input.status === "CANCELLED" ? { paymentStatus: order.paymentStatus } : {}),
      },
      data: {
        status: input.status,
        ...(input.status === "CANCELLED" && order.paymentStatus !== "PAID" ? { paymentStatus: "CANCELLED" } : {}),
      },
    });
    if (updatedCount.count !== 1) {
      throw new ApiError(409, "ORDER_UPDATED", "This order changed in another admin session. Refresh and try again.");
    }

    if (input.status === "CANCELLED") {
      const products = await transaction.product.findMany({
        where: { id: { in: [...new Set(order.items.map((item) => item.productId))] } },
      });
      if (products.length !== new Set(order.items.map((item) => item.productId)).size) {
        throw new ApiError(409, "STOCK_RESTORE_FAILED", "Product inventory is unavailable; cancellation was not applied.");
      }
      for (const product of products) {
        const productItems = order.items.filter((item) => item.productId === product.id);
        await transaction.product.update({
          where: { id: product.id },
          data: {
            weightOptions: adjustVariantStock(
              product.weightOptions,
              productItems,
              1,
              product.name,
            ),
          },
        });
      }
    }

    await transaction.orderEvent.create({
      data: {
        orderId: order.id,
        actor,
        eventType: "ORDER_STATUS_CHANGED",
        fromValue: order.status,
        toValue: input.status,
        note: input.note || null,
      },
    });
    if (input.status === "CANCELLED" && order.paymentStatus !== "PAID") {
      await transaction.orderEvent.create({
        data: {
          orderId: order.id,
          actor,
          eventType: "PAYMENT_STATUS_CHANGED",
          fromValue: order.paymentStatus,
          toValue: "CANCELLED",
          note: input.note || null,
        },
      });
    }
    return loadAdminOrder(transaction, orderNumber);
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (hasPrismaErrorCode(error, "P2034")) {
      throw new ApiError(409, "ORDER_UPDATED", "This order or inventory changed in another admin session. Refresh and try again.");
    }
    throw error;
  }
}

export async function updateAdminPaymentStatus(orderNumber: string, input: PaymentStatusUpdate, actor: string) {
  return prisma.$transaction(async (transaction) => {
    const order = await transaction.order.findUnique({ where: { orderNumber } });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (order.status === "CANCELLED" && input.paymentStatus === "PAID") {
      throw new ApiError(409, "INVALID_PAYMENT_TRANSITION", "A cancelled order cannot be marked paid.");
    }
    if (order.paymentStatus !== input.paymentStatus) {
      const updated = await transaction.order.updateMany({
        where: { id: order.id, paymentStatus: order.paymentStatus, status: order.status },
        data: { paymentStatus: input.paymentStatus },
      });
      if (updated.count !== 1) {
        throw new ApiError(409, "ORDER_UPDATED", "Payment details changed in another admin session. Refresh and try again.");
      }
      await transaction.orderEvent.create({
        data: {
          orderId: order.id,
          actor,
          eventType: "PAYMENT_STATUS_CHANGED",
          fromValue: order.paymentStatus,
          toValue: input.paymentStatus,
          note: input.note || null,
        },
      });
    }
    return loadAdminOrder(transaction, orderNumber);
  });
}

export async function updateAdminOrderNote(orderNumber: string, input: OrderNoteUpdate, actor: string) {
  return prisma.$transaction(async (transaction) => {
    const order = await transaction.order.findUnique({ where: { orderNumber } });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
    await transaction.order.update({
      where: { id: order.id },
      data: {
        internalNote: input.note,
        events: {
          create: {
            actor,
            eventType: "INTERNAL_NOTE_UPDATED",
            fromValue: order.internalNote,
            toValue: input.note,
          },
        },
      },
    });
    return loadAdminOrder(transaction, orderNumber);
  });
}

export async function updateAdminOrderTracking(orderNumber: string, input: OrderTrackingUpdate, actor: string) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const order = await transaction.order.findUnique({ where: { orderNumber } });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");

      const current = {
        courierName: order.courierName,
        trackingNumber: order.trackingNumber,
        trackingUrl: order.trackingUrl,
        estimatedDeliveryDate: order.estimatedDeliveryDate?.toISOString().slice(0, 10) ?? null,
      };
      const next = {
        courierName: input.courierName === undefined ? current.courierName : input.courierName,
        trackingNumber: input.trackingNumber === undefined ? current.trackingNumber : input.trackingNumber,
        trackingUrl: input.trackingUrl === undefined ? current.trackingUrl : input.trackingUrl,
        estimatedDeliveryDate:
          input.estimatedDeliveryDate === undefined ? current.estimatedDeliveryDate : input.estimatedDeliveryDate,
      };
      const changedFields = Object.keys(current).filter(
        (field) => current[field as keyof typeof current] !== next[field as keyof typeof next],
      );

      const data: Prisma.OrderUpdateInput = {
        ...(changedFields.includes("courierName") ? { courierName: next.courierName } : {}),
        ...(changedFields.includes("trackingNumber") ? { trackingNumber: next.trackingNumber } : {}),
        ...(changedFields.includes("trackingUrl") ? { trackingUrl: next.trackingUrl } : {}),
        ...(changedFields.includes("estimatedDeliveryDate")
          ? {
              estimatedDeliveryDate: next.estimatedDeliveryDate
                ? new Date(`${next.estimatedDeliveryDate}T00:00:00.000Z`)
                : null,
            }
          : {}),
      };
      if (changedFields.length > 0) {
        await transaction.order.update({ where: { id: order.id }, data });
      }

      const fromValue = Object.fromEntries(changedFields.map((field) => [field, current[field as keyof typeof current]]));
      const toValue = Object.fromEntries(changedFields.map((field) => [field, next[field as keyof typeof next]]));
      await transaction.orderEvent.create({
        data: {
          orderId: order.id,
          actor,
          eventType: "TRACKING_INFO_UPDATED",
          fromValue: JSON.stringify(fromValue),
          toValue: JSON.stringify(toValue),
          note: input.note || null,
        },
      });
      return loadAdminOrder(transaction, orderNumber);
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (hasPrismaErrorCode(error, "P2034")) {
      throw new ApiError(409, "ORDER_UPDATED", "This order changed in another admin session. Refresh and try again.");
    }
    throw error;
  }
}
