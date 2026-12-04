import type { Request, Response } from "express";
import { createOrderSchema, orderAccessTokenSchema, orderNumberParamsSchema, orderTrackingTokenSchema } from "../routes/orders.schemas.js";
import { createOrder, getOrderByNumber, getOrderTrackingByNumber } from "../services/orders.service.js";

export async function postOrder(request: Request, response: Response): Promise<void> {
  const input = createOrderSchema.parse(request.body);
  const order = await createOrder(input, request.customer?.id);
  response.setHeader("Cache-Control", "no-store");
  response.status(201).json({ data: order });
}

export async function readOrder(request: Request, response: Response): Promise<void> {
  const { orderNumber } = orderNumberParamsSchema.parse(request.params);
  const token = orderAccessTokenSchema.safeParse(request.headers["x-order-access-token"]);
  const order = await getOrderByNumber(orderNumber, token.success ? token.data : "", request.customer?.id);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: order });
}

export async function readOrderTracking(request: Request, response: Response): Promise<void> {
  const { orderNumber } = orderNumberParamsSchema.parse(request.params);
  const accessToken = orderAccessTokenSchema.safeParse(request.headers["x-order-access-token"]);
  const trackingToken = orderTrackingTokenSchema.safeParse(request.headers["x-order-tracking-token"]);
  response.setHeader("Cache-Control", "no-store");
  const order = await getOrderTrackingByNumber(
    orderNumber, accessToken.data ?? "", request.customer?.id, trackingToken.data,
  );
  response.status(200).json({ data: order });
}
