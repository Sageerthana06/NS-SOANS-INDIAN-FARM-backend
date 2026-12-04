import assert from "node:assert/strict";
import test from "node:test";
import {
  createCustomerSessionCredentials,
  hashCustomerSessionToken,
  serializeClearedCustomerSessionCookie,
  serializeCustomerSessionCookie,
} from "./customer-session.service.js";

test("customer sessions use an opaque token, a stored digest, and an API-wide HttpOnly cookie", () => {
  const credentials = createCustomerSessionCredentials();
  assert.notEqual(credentials.token, credentials.tokenHash);
  assert.equal(credentials.tokenHash, hashCustomerSessionToken(credentials.token));

  const cookie = serializeCustomerSessionCookie(credentials.token, true);
  assert.match(cookie, /Path=\/api\/v1(?:;|$)/);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Secure/i);
  assert.match(serializeClearedCustomerSessionCookie(false), /Max-Age=0/);
});

test("unchecked Remember Me keeps the cookie browser-scoped and shortens server expiration", () => {
  const credentials = createCustomerSessionCredentials(false);
  const cookie = serializeCustomerSessionCookie(credentials.token, true, false);
  assert.doesNotMatch(cookie, /Max-Age|Expires/i);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.ok(credentials.expiresAt.getTime() - Date.now() <= 12 * 60 * 60 * 1000);
});
