import assert from "node:assert/strict";
import test from "node:test";
import { buildAdminCustomers, filterAdminCustomers, type AdminCustomerOrder } from "./admin-customers.js";

function order(overrides: Partial<AdminCustomerOrder> = {}): AdminCustomerOrder {
  return {
    orderNumber: "NSF-20261202-ABCDEF0123456789",
    status: "DELIVERED",
    paymentStatus: "PAID",
    email: "customer@example.com",
    phone: "9876543210",
    firstName: "Asha",
    lastName: "Rao",
    address: "10 Farm Road",
    city: "Kundapura",
    state: "Karnataka",
    postalCode: "576201",
    country: "India",
    totalAmount: "125.50",
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    items: [{
      id: "item-1",
      name: "Farm Spice",
      weight: "250g",
      quantity: 2,
      unitPrice: "50.25",
      lineTotal: "100.50",
    }],
    ...overrides,
  };
}

test("aggregates saved orders by normalized email and excludes cancelled orders from purchase totals", () => {
  const result = buildAdminCustomers([
    order(),
    order({
      orderNumber: "NSF-20261101-ABCDEF0123456789",
      email: " CUSTOMER@example.com ",
      status: "CANCELLED",
      totalAmount: "999",
      createdAt: new Date("2026-11-01T10:00:00.000Z"),
    }),
  ], new Date("2026-12-02T10:00:00.000Z"));

  const customer = result.customers[0];
  assert.ok(customer);
  assert.equal(result.customers.length, 1);
  assert.equal(customer.totalOrders, 2);
  assert.equal(customer.totalPurchaseAmount, 125.5);
  assert.equal(customer.orders[0]?.items[0]?.unitPrice, 50.25);
  assert.equal(result.stats.totalCustomers, 1);
  assert.equal(result.stats.newCustomers, 0);
  assert.equal(result.stats.activeCustomers, 1);
  assert.equal(result.stats.totalCustomerOrders, 2);
});

test("returns zeroed statistics and no customers when there are no saved checkout orders", () => {
  assert.deepEqual(buildAdminCustomers([], new Date("2026-12-02T10:00:00.000Z")), {
    customers: [],
    stats: {
      totalCustomers: 0,
      newCustomers: 0,
      activeCustomers: 0,
      totalCustomerOrders: 0,
    },
  });
});

test("filters customers by first order date, contact details, and recent order activity", () => {
  const result = buildAdminCustomers([
    order(),
    order({
      email: "older@example.com",
      phone: "1112223333",
      status: "CANCELLED",
      createdAt: new Date("2026-01-01T10:00:00.000Z"),
    }),
  ], new Date("2026-12-02T10:00:00.000Z"));

  assert.equal(filterAdminCustomers(result.customers, { search: "asha", activity: "RECENT" }, new Date("2026-12-02T10:00:00.000Z")).length, 1);
  assert.equal(filterAdminCustomers(result.customers, { search: "9876543210" }).length, 1);
  assert.equal(filterAdminCustomers(result.customers, { search: "customer@example.com" }).length, 1);
  assert.equal(filterAdminCustomers(result.customers, { from: "2026-12-01T00:00:00.000Z" }).length, 1);
  assert.equal(filterAdminCustomers(result.customers, { activity: "RECENT" }, new Date("2026-12-02T10:00:00.000Z")).length, 1);
});
