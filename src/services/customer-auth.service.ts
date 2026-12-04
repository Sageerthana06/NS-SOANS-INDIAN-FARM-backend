import bcrypt from "bcryptjs";
import type { CustomerLoginInput, CustomerRegistrationInput } from "../routes/customer-auth.schemas.js";
import { prisma } from "../config/database.js";
import { ApiError } from "../errors/api-error.js";
import { guestOrderClaimWhere } from "./orders.service.js";
import {
  createCustomerSession,
  createCustomerSessionCredentials,
  storeCustomerSession,
} from "./customer-session.service.js";

function hasPrismaErrorCode(error: unknown, code: string): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

function guestOrderUnavailable(): ApiError {
  return new ApiError(404, "GUEST_ORDER_UNAVAILABLE", "This order is unavailable for account creation.");
}

export async function registerCustomer(input: CustomerRegistrationInput, orderAccessToken?: string) {
  if (input.orderNumber && !orderAccessToken) throw guestOrderUnavailable();
  const claimWhere = input.orderNumber && orderAccessToken
    ? guestOrderClaimWhere(input.orderNumber, orderAccessToken)
    : null;
  const passwordHash = await bcrypt.hash(input.password, 12);
  const credentials = createCustomerSessionCredentials();
  try {
    const customer = await prisma.$transaction(async (transaction) => {
      const guestOrder = claimWhere ? await transaction.order.findFirst({
        where: claimWhere,
        select: { id: true, email: true },
      }) : null;
      if (claimWhere && !guestOrder) throw guestOrderUnavailable();
      if (guestOrder?.email && guestOrder.email.trim().toLowerCase() !== input.email) {
        throw new ApiError(422, "ORDER_EMAIL_MISMATCH", "Use the email address entered at checkout.");
      }

      const account = await transaction.customerAccount.create({
        data: { email: input.email, passwordHash },
        select: { id: true, email: true },
      });
      if (guestOrder && claimWhere) {
        const linked = await transaction.order.updateMany({
          where: { ...claimWhere, id: guestOrder.id },
          data: { customerId: account.id },
        });
        if (linked.count !== 1) throw guestOrderUnavailable();
      }
      await storeCustomerSession(transaction, account.id, credentials);
      return account;
    });
    return { customer, token: credentials.token };
  } catch (error) {
    if (hasPrismaErrorCode(error, "P2002")) {
      throw new ApiError(409, "CUSTOMER_ALREADY_REGISTERED", "An account with this email already exists. Please sign in.");
    }
    throw error;
  }
}

export async function loginCustomer(input: CustomerLoginInput) {
  const customer = await prisma.customerAccount.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, passwordHash: true },
  });
  if (!customer) {
    await bcrypt.hash(input.password, 12);
    throw new ApiError(401, "INVALID_CUSTOMER_CREDENTIALS", "Invalid email or password.");
  }
  if (!(await bcrypt.compare(input.password, customer.passwordHash))) {
    throw new ApiError(401, "INVALID_CUSTOMER_CREDENTIALS", "Invalid email or password.");
  }

  const token = await createCustomerSession(customer.id, input.rememberMe);
  return { customer: { id: customer.id, email: customer.email }, token };
}
