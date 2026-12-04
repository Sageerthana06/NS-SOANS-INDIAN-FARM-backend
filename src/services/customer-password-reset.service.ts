import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../config/database.js";
import { env } from "../config/env.js";
import { ApiError } from "../errors/api-error.js";
import { hashCustomerSessionToken } from "./customer-session.service.js";

const resetHashPrefix = "password-reset:";
const resetDurationMs = 30 * 60 * 1000;
const resendDelayMs = 60 * 1000;

function resetHash(token: string): string {
  return resetHashPrefix + hashCustomerSessionToken(token);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { CUSTOMER_RESET_MAIL_URL, CUSTOMER_RESET_MAIL_FROM, CUSTOMER_RESET_MAIL_KEY, FRONTEND_ORIGIN } = env;
  if (!CUSTOMER_RESET_MAIL_URL || !CUSTOMER_RESET_MAIL_FROM || !FRONTEND_ORIGIN) {
    throw new ApiError(503, "PASSWORD_RESET_UNAVAILABLE", "Reset email is unavailable. Please contact customer support.");
  }
  const mailUrl = new URL(CUSTOMER_RESET_MAIL_URL);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(mailUrl.hostname);
  if (mailUrl.protocol !== "https:" && !(loopback && mailUrl.protocol === "http:" && env.NODE_ENV !== "production")) {
    throw new ApiError(503, "PASSWORD_RESET_UNAVAILABLE", "Reset email is unavailable. Please contact customer support.");
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = resetHash(token);
  const now = Date.now();
  const issued = await prisma.$transaction(async (transaction) => {
    const account = await transaction.customerAccount.findUnique({ where: { email }, select: { id: true } });
    if (!account) return false;
    const resets = { customerId: account.id, tokenHash: { startsWith: resetHashPrefix } };
    const recent = await transaction.customerSession.findFirst({
      where: { ...resets, createdAt: { gt: new Date(now - resendDelayMs) } },
      select: { id: true },
    });
    if (recent) return false;
    await transaction.customerSession.deleteMany({ where: resets });
    await transaction.customerSession.create({
      data: { customerId: account.id, tokenHash, expiresAt: new Date(now + resetDurationMs) },
    });
    return true;
  }, { isolationLevel: "Serializable" }).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") return false;
    throw error;
  });
  if (!issued) return;

  const link = new URL("/account", FRONTEND_ORIGIN);
  link.hash = new URLSearchParams({ reset: token }).toString();
  try {
    const response = await fetch(mailUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(CUSTOMER_RESET_MAIL_KEY ? { Authorization: `Bearer ${CUSTOMER_RESET_MAIL_KEY}` } : {}),
      },
      body: JSON.stringify({
        from: `NS SOANS INDIAN FARM <${CUSTOMER_RESET_MAIL_FROM}>`,
        to: [email],
        subject: "Reset your NS SOANS INDIAN FARM password",
        text: `Use this link to reset your password within 30 minutes.\n\n${link.href}\n\nIf you didn't request a new password, ignore this email.`,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(7_000),
    });
    if (response.ok) return;
  } catch {
    // Keep the response consistent for known and unknown accounts.
  }
  await prisma.customerSession.deleteMany({ where: { tokenHash } });
}

export async function completePasswordReset(token: string, password: string): Promise<void> {
  const tokenHash = resetHash(token);
  const invalidLink = () => new ApiError(400, "INVALID_PASSWORD_RESET", "This reset link is invalid or has expired. Request a new one.");
  const reset = await prisma.customerSession.findFirst({
    where: { tokenHash, expiresAt: { gt: new Date() } },
    select: { id: true, customerId: true },
  });
  if (!reset) throw invalidLink();

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (transaction) => {
    const consumed = await transaction.customerSession.deleteMany({
      where: { id: reset.id, expiresAt: { gt: new Date() } },
    });
    if (consumed.count !== 1) throw invalidLink();
    await transaction.customerAccount.update({ where: { id: reset.customerId }, data: { passwordHash } });
    await transaction.customerSession.deleteMany({ where: { customerId: reset.customerId } });
  });
}
