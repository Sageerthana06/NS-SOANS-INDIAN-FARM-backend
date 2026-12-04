import type { Request, Response } from "express";
import { adminCustomerListSchema, adminCustomerParamsSchema } from "../routes/admin-customer.schemas.js";
import { getAdminCustomer, listAdminCustomers } from "../services/admin-customers.service.js";

export async function listCustomersForAdmin(request: Request, response: Response): Promise<void> {
  const query = adminCustomerListSchema.parse(request.query);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: await listAdminCustomers(query) });
}

export async function readCustomerForAdmin(request: Request, response: Response): Promise<void> {
  const { customerId } = adminCustomerParamsSchema.parse(request.params);
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: await getAdminCustomer(customerId) });
}
