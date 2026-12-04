import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { ApiError } from "../errors/api-error.js";

const databaseUnavailableCodes = new Set([
  "P1000",
  "P1001",
  "P1002",
  "P1003",
  "P1010",
  "P1011",
  "P1017",
  "P2024",
  "P2037",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
]);

function isDatabaseUnavailable(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 3; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    const code = "code" in current ? current.code : undefined;
    if (typeof code === "string" && (databaseUnavailableCodes.has(code) || code.startsWith("08"))) {
      return true;
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

function safeErrorDetails(error: unknown): string {
  const details =
    error instanceof Error ? error.stack ?? `${error.name}: ${error.message}` : String(error);

  return details
    .split(env.DATABASE_URL)
    .join("[REDACTED_DATABASE_URL]")
    .replace(/\bpostgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[REDACTED_DATABASE_URL]")
    .replace(
      /\b(password|passwd|pwd)\s*([=:])\s*("[^"]*"|'[^']*'|[^,\s;&]+)/gi,
      "$1$2[REDACTED]",
    );
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (env.NODE_ENV === "development") {
    console.error("API error:\n" + safeErrorDetails(error));
  }

  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message: "Request parameters are invalid.",
      },
    });
    return;
  }

  if (error instanceof ApiError) {
    response.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
      },
    });
    return;
  }

  if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
    response.status(409).json({
      error: {
        code: "PRODUCT_CONFLICT",
        message: "A product with this identifier or URL already exists.",
      },
    });
    return;
  }

  if (isDatabaseUnavailable(error)) {
    response.status(503).json({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "The database connection is unavailable. Please try again later.",
      },
    });
    return;
  }

  response.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    },
  });
};
