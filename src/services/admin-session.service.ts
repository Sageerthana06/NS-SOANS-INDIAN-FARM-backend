import { createHash, randomBytes } from "node:crypto";
import type { Request } from "express";

const sessionCookieName = "ns_soans_admin_session";
const sessionDurationMs = 8 * 60 * 60 * 1000;
const sessions = new Map<string, number>();

function digestSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createAdminSession(): string {
  const now = Date.now();
  for (const [digest, expiresAt] of sessions) {
    if (expiresAt <= now) {
      sessions.delete(digest);
    }
  }

  const token = randomBytes(32).toString("base64url");
  sessions.set(digestSessionToken(token), now + sessionDurationMs);
  return token;
}

export function hasAdminSession(request: Request): boolean {
  const cookiePrefix = `${sessionCookieName}=`;
  const token = request.headers.cookie
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(cookiePrefix))
    ?.slice(cookiePrefix.length);

  if (!token) {
    return false;
  }

  const digest = digestSessionToken(token);
  const expiresAt = sessions.get(digest);

  if (!expiresAt || expiresAt <= Date.now()) {
    sessions.delete(digest);
    return false;
  }

  return true;
}

export function deleteAdminSession(request: Request): void {
  const cookiePrefix = `${sessionCookieName}=`;
  const token = request.headers.cookie
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(cookiePrefix))
    ?.slice(cookiePrefix.length);

  if (token) {
    sessions.delete(digestSessionToken(token));
  }
}

export function serializeAdminSessionCookie(token: string, secure: boolean): string {
  return [
    `${sessionCookieName}=${token}`,
    "Path=/api/v1/admin",
    `Max-Age=${sessionDurationMs / 1000}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function serializeClearedAdminSessionCookie(secure: boolean): string {
  return [
    `${sessionCookieName}=`,
    "Path=/api/v1/admin",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}
