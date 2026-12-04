import assert from "node:assert/strict";
import test from "node:test";
import { customerLoginSchema, customerPasswordResetSchema, customerRegistrationSchema } from "./customer-auth.schemas.js";

test("normalizes customer email and validates password length", () => {
  const parsed = customerRegistrationSchema.parse({
    email: "  Buyer@Example.com ",
    password: "a-secure-password",
  });
  assert.equal(parsed.email, "buyer@example.com");
  assert.equal(customerRegistrationSchema.safeParse({ email: "buyer@example.com", password: "short" }).success, false);
  assert.equal(customerLoginSchema.safeParse({ email: "buyer@example.com", password: "x".repeat(73) }).success, false);
  assert.equal(customerRegistrationSchema.safeParse({ email: "buyer@example.com", password: "é".repeat(37) }).success, false);
});

test("defaults existing login callers to a persistent cookie and validates reset credentials", () => {
  const credentials = { email: "buyer@example.com", password: "a-secure-password" };
  assert.equal(customerLoginSchema.parse(credentials).rememberMe, true);
  assert.equal(customerLoginSchema.parse({ ...credentials, rememberMe: false }).rememberMe, false);
  assert.equal(customerLoginSchema.safeParse({ ...credentials, rememberMe: "true" }).success, false);
  assert.equal(customerPasswordResetSchema.safeParse({ token: "a".repeat(43), password: credentials.password }).success, true);
  assert.equal(customerPasswordResetSchema.safeParse({ token: "invalid", password: credentials.password }).success, false);
});
