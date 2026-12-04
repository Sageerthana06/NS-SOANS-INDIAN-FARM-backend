import type { Request, Response } from "express";
import { env } from "../config/env.js";
import {
  adminOrderListSchema,
  adminOrderParamsSchema,
  updateOrderNoteSchema,
  updateOrderStatusSchema,
  updatePaymentStatusSchema,
  updateOrderTrackingSchema,
} from "../routes/admin-order.schemas.js";
import {
  getAdminOrder,
  getAdminOrderStats,
  listAdminOrders,
  updateAdminOrderNote,
  updateAdminOrderStatus,
  updateAdminOrderTracking,
  updateAdminPaymentStatus,
} from "../services/admin-orders.service.js";

const adminActor = () => env.ADMIN_EMAIL || "admin";

export async function listOrdersForAdmin(request: Request, response: Response): Promise<void> {
  const query = adminOrderListSchema.parse(request.query);
  response.status(200).json({ data: await listAdminOrders(query) });
}

export async function readOrderStatsForAdmin(_request: Request, response: Response): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: await getAdminOrderStats() });
}

export async function readOrderForAdmin(request: Request, response: Response): Promise<void> {
  const { orderNumber } = adminOrderParamsSchema.parse(request.params);
  response.status(200).json({ data: await getAdminOrder(orderNumber) });
}

export async function changeOrderStatus(request: Request, response: Response): Promise<void> {
  const { orderNumber } = adminOrderParamsSchema.parse(request.params);
  const input = updateOrderStatusSchema.parse(request.body);
  response.status(200).json({ data: await updateAdminOrderStatus(orderNumber, input, adminActor()) });
}

export async function changePaymentStatus(request: Request, response: Response): Promise<void> {
  const { orderNumber } = adminOrderParamsSchema.parse(request.params);
  const input = updatePaymentStatusSchema.parse(request.body);
  response.status(200).json({ data: await updateAdminPaymentStatus(orderNumber, input, adminActor()) });
}

export async function changeInternalNote(request: Request, response: Response): Promise<void> {
  const { orderNumber } = adminOrderParamsSchema.parse(request.params);
  const input = updateOrderNoteSchema.parse(request.body);
  response.status(200).json({ data: await updateAdminOrderNote(orderNumber, input, adminActor()) });
}

export async function changeOrderTracking(request: Request, response: Response): Promise<void> {
  const { orderNumber } = adminOrderParamsSchema.parse(request.params);
  const input = updateOrderTrackingSchema.parse(request.body);
  response.status(200).json({ data: await updateAdminOrderTracking(orderNumber, input, adminActor()) });
}
