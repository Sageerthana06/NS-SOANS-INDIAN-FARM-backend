import type { Request, Response } from "express";
import { orderNumberParamsSchema } from "../routes/orders.schemas.js";
import { getCustomerOrderByNumber, getCustomerOrders } from "../services/orders.service.js";

export async function listCustomerOrders(request: Request, response: Response): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: await getCustomerOrders(request.customer!.id) });
}

export async function readCustomerOrder(request: Request, response: Response): Promise<void> {
  const { orderNumber } = orderNumberParamsSchema.parse(request.params);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    data: await getCustomerOrderByNumber(orderNumber, request.customer!.id),
  });
}
