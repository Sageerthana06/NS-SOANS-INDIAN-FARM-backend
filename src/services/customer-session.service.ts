import { createHash, randomBytes } from "node:crypto";
import type { Request } from "express";
import { prisma } from "../config/database.js";
import type { Prisma } from "../generated/prisma/client.js";

const sessionCookieName = "ns_soans_customer_session";
const sessionDurationMs = 14 * 24 * 60 * 60 * 1000;
const browserSessionDurationMs = 12 * 60 * 60 * 1000;

export type CustomerIdentity = {
  id: string;
  email: string;
};

function readSessionToken(request: Request): string | null {
  const cookiePrefix = `${sessionCookieName}=`;
  const token = request.headers.cookie
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(cookiePrefix))
    ?.slice(cookiePrefix.length);
  return token && /^[A-Za-z0-9_-]{40,64}$/.test(token) ? token : null;
}

export function hashCustomerSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createCustomerSessionCredentials(rememberMe = true) {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashCustomerSessionToken(token),
    expiresAt: new Date(Date.now() + (rememberMe ? sessionDurationMs : browserSessionDurationMs)),
  };
}

export async function storeCustomerSession(
  client: Prisma.TransactionClient | typeof prisma,
  customerId: string,
  credentials: ReturnType<typeof createCustomerSessionCredentials>,
): Promise<void> {
  await client.customerSession.create({
    data: {
      tokenHash: credentials.tokenHash,
      customerId,
      expiresAt: credentials.expiresAt,
    },
  });
}

export async function createCustomerSession(customerId: string, rememberMe = true): Promise<string> {
  const credentials = createCustomerSessionCredentials(rememberMe);
  await prisma.customerSession.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  await storeCustomerSession(prisma, customerId, credentials);
  return credentials.token;
}

export async function getCustomerSession(request: Request): Promise<CustomerIdentity | null> {
  const token = readSessionToken(request);
  if (!token) return null;

  const session = await prisma.customerSession.findUnique({
    where: { tokenHash: hashCustomerSessionToken(token) },
    include: { customer: { select: { id: true, email: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.customerSession.deleteMany({ where: { id: session.id } });
    return null;
  }
  return session.customer;
}

export async function deleteCustomerSession(request: Request): Promise<void> {
  const token = readSessionToken(request);
  if (!token) return;
  await prisma.customerSession.deleteMany({
    where: { tokenHash: hashCustomerSessionToken(token) },
  });
}

export function serializeCustomerSessionCookie(token: string, secure: boolean, rememberMe = true): string {
  return [
    `${sessionCookieName}=${token}`,
    "Path=/api/v1",
    ...(rememberMe ? [`Max-Age=${sessionDurationMs / 1000}`] : []),
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function serializeClearedCustomerSessionCookie(secure: boolean): string {
  return [
    `${sessionCookieName}=`,
    "Path=/api/v1",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}
