import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import { adminLoginSchema } from "../routes/admin.schemas.js";
import { verifyAdminCredentials } from "./admin-auth.service.js";

test("validates the configured admin email and bcrypt password hash", async () => {
  const passwordHash = await bcrypt.hash("correct horse battery staple", 4);

  assert.equal(
    await verifyAdminCredentials(
      "ADMIN@example.com",
      "correct horse battery staple",
      "admin@example.com",
      passwordHash,
    ),
    true,
  );
  assert.equal(
    await verifyAdminCredentials("other@example.com", "correct horse battery staple", "admin@example.com", passwordHash),
    false,
  );
  assert.equal(
    await verifyAdminCredentials("admin@example.com", "incorrect", "admin@example.com", passwordHash),
    false,
  );
});

test("rejects passwords that exceed bcrypt's 72-byte input limit", () => {
  assert.equal(adminLoginSchema.safeParse({ email: "admin@example.com", password: "a".repeat(72) }).success, true);
  assert.equal(adminLoginSchema.safeParse({ email: "admin@example.com", password: "a".repeat(73) }).success, false);
  assert.equal(adminLoginSchema.safeParse({ email: "admin@example.com", password: "é".repeat(37) }).success, false);
});
