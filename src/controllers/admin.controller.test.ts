import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import bcrypt from "bcryptjs";

const testEmail = "admin-session-test@example.invalid";
const testPassword = "test-only-admin-password";

process.env.NODE_ENV = "test";
process.env.PORT = "4000";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
process.env.ADMIN_EMAIL = testEmail;
process.env.ADMIN_PASSWORD_HASH = await bcrypt.hash(testPassword, 4);

const { default: app } = await import("../app.js");

test("admin login issues an HttpOnly session cookie that authenticates dashboard checks", async () => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  const apiUrl = `http://127.0.0.1:${address.port}/api/v1/admin`;

  try {
    const invalidResponse = await fetch(`${apiUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, password: "incorrect-password" }),
    });

    assert.equal(invalidResponse.status, 401);
    assert.equal(invalidResponse.headers.get("set-cookie"), null);
    assert.deepEqual(await invalidResponse.json(), {
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." },
    });

    const unauthenticatedSession = await fetch(`${apiUrl}/session`);
    assert.deepEqual(await unauthenticatedSession.json(), {
      data: { authenticated: false },
    });

    const apiRoot = `http://127.0.0.1:${address.port}/api/v1`;
    const unauthenticatedCustomerOrders = await fetch(`${apiRoot}/customer/orders`);
    assert.equal(unauthenticatedCustomerOrders.status, 401);
    assert.deepEqual(await unauthenticatedCustomerOrders.json(), {
      error: {
        code: "CUSTOMER_AUTH_REQUIRED",
        message: "Sign in to access your orders.",
      },
    });
    const unauthenticatedOrderRead = await fetch(`${apiRoot}/orders/NSF-20261202-ABCDEF0123456789`);
    assert.equal(unauthenticatedOrderRead.status, 404);

    const unauthenticatedOrders = await fetch(`${apiUrl}/orders`);
    assert.equal(unauthenticatedOrders.status, 401);
    assert.deepEqual(await unauthenticatedOrders.json(), {
      error: {
        code: "ADMIN_AUTH_REQUIRED",
        message: "An authenticated admin session is required.",
      },
    });

    const loginResponse = await fetch(`${apiUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });

    assert.equal(loginResponse.status, 200);
    assert.equal(loginResponse.headers.get("cache-control"), "no-store");
    assert.deepEqual(await loginResponse.json(), {
      data: { authenticated: true },
    });

    const setCookie = loginResponse.headers.get("set-cookie");
    assert.ok(setCookie);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);
    assert.match(setCookie, /Path=\/api\/v1\/admin/i);

    const cookie = setCookie.split(";", 1).join("");
    const authenticatedSession = await fetch(`${apiUrl}/session`, {
      headers: { Cookie: cookie },
    });
    assert.deepEqual(await authenticatedSession.json(), {
      data: { authenticated: true },
    });

    const unauthenticatedCustomers = await fetch(`${apiUrl}/customers`);
    assert.equal(unauthenticatedCustomers.status, 401);

    const unauthenticatedOrderStats = await fetch(`${apiUrl}/orders/stats`);
    assert.equal(unauthenticatedOrderStats.status, 401);

    const customerCookieCannotUpdateTracking = await fetch(
      `${apiUrl}/orders/NSF-20261202-ABCDEF0123456789/tracking`,
      {
        method: "PATCH",
        headers: {
          Cookie: "ns_soans_customer_session=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ courierName: "Courier" }),
      },
    );
    assert.equal(customerCookieCannotUpdateTracking.status, 401);

    const unauthenticatedProducts = await fetch(`${apiUrl}/products`);
    assert.equal(unauthenticatedProducts.status, 401);

    const unauthenticatedLogout = await fetch(`${apiUrl}/logout`, { method: "POST" });
    assert.equal(unauthenticatedLogout.status, 401);

    const logoutResponse = await fetch(`${apiUrl}/logout`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    assert.equal(logoutResponse.status, 200);
    assert.match(logoutResponse.headers.get("set-cookie") || "", /Max-Age=0/i);
    assert.deepEqual(await logoutResponse.json(), { data: { authenticated: false } });

    const sessionAfterLogout = await fetch(`${apiUrl}/session`, {
      headers: { Cookie: cookie },
    });
    assert.deepEqual(await sessionAfterLogout.json(), {
      data: { authenticated: false },
    });

    const forgedSession = await fetch(`${apiUrl}/session`, {
      headers: { Cookie: "ns_soans_admin_session=not-a-valid-session" },
    });
    assert.deepEqual(await forgedSession.json(), {
      data: { authenticated: false },
    });
  } finally {
    server.close();
    await once(server, "close");
  }
});
