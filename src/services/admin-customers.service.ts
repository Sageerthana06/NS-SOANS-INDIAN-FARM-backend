import { prisma } from "../config/database.js";
import { ApiError } from "../errors/api-error.js";
import { buildAdminCustomers, filterAdminCustomers } from "../utils/admin-customers.js";
import type { adminCustomerListSchema } from "../routes/admin-customer.schemas.js";
import type { z } from "zod";

type CustomerListQuery = z.infer<typeof adminCustomerListSchema>;

async function loadAdminCustomers() {
  const orders = await prisma.order.findMany({
    select: {
      orderNumber: true,
      status: true,
      paymentStatus: true,
      email: true,
      phone: true,
      firstName: true,
      lastName: true,
      address: true,
      city: true,
      state: true,
      postalCode: true,
      country: true,
      totalAmount: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          name: true,
          weight: true,
          quantity: true,
          unitPrice: true,
          lineTotal: true,
        },
        orderBy: { id: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return buildAdminCustomers(orders);
}

export async function listAdminCustomers(query: CustomerListQuery) {
  const result = await loadAdminCustomers();
  return {
    customers: filterAdminCustomers(result.customers, query).map((customer) => ({
      id: customer.id,
      email: customer.email,
      phone: customer.phone,
      firstName: customer.firstName,
      lastName: customer.lastName,
      firstOrderAt: customer.firstOrderAt,
      lastOrderAt: customer.lastOrderAt,
      registrationDate: null,
      totalOrders: customer.totalOrders,
      totalPurchaseAmount: customer.totalPurchaseAmount,
    })),
    stats: result.stats,
  };
}

export async function getAdminCustomer(customerId: string) {
  const result = await loadAdminCustomers();
  const customer = result.customers.find((entry) => entry.id === customerId);
  if (!customer) {
    throw new ApiError(404, "CUSTOMER_NOT_FOUND", "Customer not found.");
  }
  return {
    ...customer,
    registrationDate: null,
  };
}
