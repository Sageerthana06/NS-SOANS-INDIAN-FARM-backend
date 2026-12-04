import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { adminLoginSchema } from "../routes/admin.schemas.js";
import { verifyAdminCredentials } from "../services/admin-auth.service.js";
import {
  createAdminSession,
  deleteAdminSession,
  hasAdminSession,
  serializeClearedAdminSessionCookie,
  serializeAdminSessionCookie,
} from "../services/admin-session.service.js";

export async function loginAdmin(request: Request, response: Response): Promise<void> {
  const { email, password } = adminLoginSchema.parse(request.body);
  response.setHeader("Cache-Control", "no-store");

  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD_HASH) {
    response.status(503).json({
      error: {
        code: "ADMIN_LOGIN_NOT_CONFIGURED",
        message: "Admin login is not configured.",
      },
    });
    return;
  }

  const authenticated = await verifyAdminCredentials(
    email,
    password,
    env.ADMIN_EMAIL,
    env.ADMIN_PASSWORD_HASH,
  );

  if (!authenticated) {
    response.status(401).json({
      error: {
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      },
    });
    return;
  }

  const sessionToken = createAdminSession();
  response.setHeader(
    "Set-Cookie",
    serializeAdminSessionCookie(sessionToken, env.NODE_ENV === "production"),
  );
  response.status(200).json({ data: { authenticated: true } });
}

export function getAdminSession(request: Request, response: Response): void {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ data: { authenticated: hasAdminSession(request) } });
}

export function logoutAdmin(request: Request, response: Response): void {
  deleteAdminSession(request);
  response.setHeader("Cache-Control", "no-store");
  response.setHeader(
    "Set-Cookie",
    serializeClearedAdminSessionCookie(env.NODE_ENV === "production"),
  );
  response.status(200).json({ data: { authenticated: false } });
}
