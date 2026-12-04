import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { prisma } from "../config/database.js";
import {
  customerLoginSchema,
  customerPasswordResetRequestSchema,
  customerPasswordResetSchema,
  customerRegistrationSchema,
} from "../routes/customer-auth.schemas.js";
import { orderAccessTokenSchema } from "../routes/orders.schemas.js";
import { deleteCustomerSession, serializeClearedCustomerSessionCookie, serializeCustomerSessionCookie } from "../services/customer-session.service.js";
import { loginCustomer, registerCustomer } from "../services/customer-auth.service.js";
import { completePasswordReset, requestPasswordReset } from "../services/customer-password-reset.service.js";

function setSessionCookie(response: Response, token: string, rememberMe = true): void {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Set-Cookie", serializeCustomerSessionCookie(token, env.NODE_ENV === "production", rememberMe));
}

export async function registerCustomerAccount(request: Request, response: Response): Promise<void> {
  const input = customerRegistrationSchema.parse(request.body);
  const accessToken = orderAccessTokenSchema.safeParse(request.headers["x-order-access-token"]);
  const result = await registerCustomer(input, accessToken.data);
  setSessionCookie(response, result.token);
  response.status(201).json({ data: { authenticated: true, customer: result.customer } });
}

export async function loginCustomerAccount(request: Request, response: Response): Promise<void> {
  const input = customerLoginSchema.parse(request.body);
  const result = await loginCustomer(input);
  setSessionCookie(response, result.token, input.rememberMe);
  response.status(200).json({ data: { authenticated: true, customer: result.customer } });
}

export async function requestCustomerPasswordReset(request: Request, response: Response): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  const { email } = customerPasswordResetRequestSchema.parse(request.body);
  await requestPasswordReset(email);
  response.status(202).json({ data: { accepted: true } });
}

export async function completeCustomerPasswordReset(request: Request, response: Response): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  const { token, password } = customerPasswordResetSchema.parse(request.body);
  await completePasswordReset(token, password);
  response.setHeader("Set-Cookie", serializeClearedCustomerSessionCookie(env.NODE_ENV === "production"));
  response.status(200).json({ data: { updated: true } });
}

export async function readCustomerSession(request: Request, response: Response): Promise<void> {
  response.setHeader("Cache-Control", "no-store");
  const customer = request.customer;
  const checkoutDetails = customer ? await prisma.order.findFirst({
    where: { customerId: customer.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      firstName: true,
      lastName: true,
      phone: true,
      address: true,
      city: true,
      state: true,
      postalCode: true,
      country: true,
    },
  }) : null;
  response.status(200).json({
    data: {
      authenticated: Boolean(customer),
      ...(customer ? { customer, checkoutDetails } : {}),
    },
  });
}

export async function logoutCustomer(request: Request, response: Response): Promise<void> {
  await deleteCustomerSession(request);
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Set-Cookie", serializeClearedCustomerSessionCookie(env.NODE_ENV === "production"));
  response.status(200).json({ data: { authenticated: false } });
}
