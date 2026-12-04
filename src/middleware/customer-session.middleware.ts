import type { NextFunction, Request, Response } from "express";
import { getCustomerSession } from "../services/customer-session.service.js";

export async function optionalCustomer(request: Request, _response: Response, next: NextFunction): Promise<void> {
  const customer = await getCustomerSession(request);
  if (customer) request.customer = customer;
  else delete request.customer;
  next();
}

export async function requireCustomer(request: Request, response: Response, next: NextFunction): Promise<void> {
  const customer = await getCustomerSession(request);
  if (customer) request.customer = customer;
  else delete request.customer;
  if (!request.customer) {
    response.status(401).json({
      error: { code: "CUSTOMER_AUTH_REQUIRED", message: "Sign in to access your orders." },
    });
    return;
  }
  next();
}
