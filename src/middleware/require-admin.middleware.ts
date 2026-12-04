import type { Request, Response, NextFunction } from "express";
import { hasAdminSession } from "../services/admin-session.service.js";

export function requireAdmin(request: Request, response: Response, next: NextFunction): void {
  if (!hasAdminSession(request)) {
    response.status(401).json({
      error: {
        code: "ADMIN_AUTH_REQUIRED",
        message: "An authenticated admin session is required.",
      },
    });
    return;
  }

  next();
}
