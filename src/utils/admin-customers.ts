import { createHash } from "node:crypto";

const recentActivityMs = 30 * 24 * 60 * 60 * 1000;

export type AdminCustomerOrder = {
  orderNumber: string;
  status: string;
  paymentStatus: string;
  email: string | null;
  phone: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  totalAmount: unknown;
  createdAt: Date;
  items: Array<{
    id: string;
    name: string;
    weight: string;
    quantity: number;
    unitPrice: unknown;
    lineTotal: unknown;
  }>;
};

function toAmount(value: unknown): number {
  const amount = Number(String(value));
  return Number.isFinite(amount) ? amount : 0;
}

function customerId(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function buildAdminCustomers(orders: AdminCustomerOrder[], now = new Date()) {
  const customers = new Map<string, {
    id: string;
    email: string;
    phone: string;
    firstName: string;
    lastName: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    firstOrderAt: Date;
    lastOrderAt: Date | null;
    totalOrders: number;
    totalPurchaseAmount: number;
    orders: Array<{
      orderNumber: string;
      status: string;
      paymentStatus: string;
      createdAt: Date;
      totalAmount: number;
      items: Array<{
        id: string;
        name: string;
        weight: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
      }>;
    }>;
  }>();

  for (const order of orders) {
    const email = order.email?.trim().toLowerCase() || "";
    const key = email || `phone:${order.phone.replace(/\D/g, "")}`;

    let customer = customers.get(key);
    if (!customer) {
      customer = {
        id: customerId(key),
        email,
        phone: order.phone,
        firstName: order.firstName,
        lastName: order.lastName,
        address: order.address,
        city: order.city,
        state: order.state,
        postalCode: order.postalCode,
        country: order.country,
        firstOrderAt: order.createdAt,
        lastOrderAt: null,
        totalOrders: 0,
        totalPurchaseAmount: 0,
        orders: [],
      };
      customers.set(key, customer);
    }

    if (order.createdAt < customer.firstOrderAt) customer.firstOrderAt = order.createdAt;
    if (order.createdAt >= (customer.lastOrderAt || new Date(0)) && order.status !== "CANCELLED") {
      customer.lastOrderAt = order.createdAt;
      customer.phone = order.phone;
      customer.firstName = order.firstName;
      customer.lastName = order.lastName;
      customer.address = order.address;
      customer.city = order.city;
      customer.state = order.state;
      customer.postalCode = order.postalCode;
      customer.country = order.country;
    }

    customer.totalOrders += 1;
    if (order.status !== "CANCELLED") {
      customer.totalPurchaseAmount += toAmount(order.totalAmount);
    }
    customer.orders.push({
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      createdAt: order.createdAt,
      totalAmount: toAmount(order.totalAmount),
      items: order.items.map((item) => ({
        ...item,
        unitPrice: toAmount(item.unitPrice),
        lineTotal: toAmount(item.lineTotal),
      })),
    });
  }

  const result = [...customers.values()].sort((a, b) => b.firstOrderAt.getTime() - a.firstOrderAt.getTime());
  const recentFrom = new Date(now.getTime() - recentActivityMs);
  const stats = {
    totalCustomers: result.length,
    newCustomers: result.filter((customer) => customer.firstOrderAt >= recentFrom).length,
    activeCustomers: result.filter((customer) => customer.lastOrderAt !== null && customer.lastOrderAt >= recentFrom).length,
    totalCustomerOrders: result.reduce((sum, customer) => sum + customer.totalOrders, 0),
  };

  return { customers: result, stats };
}

export function filterAdminCustomers(
  customers: ReturnType<typeof buildAdminCustomers>["customers"],
  filters: {
    search?: string | undefined;
    from?: string | undefined;
    to?: string | undefined;
    activity?: "ALL" | "RECENT" | undefined;
  },
  now = new Date(),
) {
  const search = filters.search?.trim().toLowerCase();
  const recentFrom = new Date(now.getTime() - recentActivityMs);
  const from = filters.from ? new Date(filters.from) : null;
  const to = filters.to ? new Date(filters.to) : null;

  return customers.filter((customer) => {
    const fullName = `${customer.firstName} ${customer.lastName}`.toLowerCase();
    if (search && ![fullName, customer.phone.toLowerCase(), customer.email].some((value) => value.includes(search))) {
      return false;
    }
    if (from && customer.firstOrderAt < from) return false;
    if (to && customer.firstOrderAt > to) return false;
    if (filters.activity === "RECENT" && (!customer.lastOrderAt || customer.lastOrderAt < recentFrom)) {
      return false;
    }
    return true;
  });
}
