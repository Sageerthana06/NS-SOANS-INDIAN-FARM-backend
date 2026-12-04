import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { env } from "../config/env.js";
import { errorHandler } from "./error.middleware.js";

test("reports a database connection failure distinctly from an unexpected server error", async () => {
  const originalNodeEnv = env.NODE_ENV;
  env.NODE_ENV = "production";

  const app = express();
  app.get("/database-error", (_request, _response, next) => {
    next(Object.assign(new Error("connection refused"), { code: "P1001" }));
  });
  app.get("/unexpected-error", (_request, _response, next) => {
    next(new Error("unexpected failure"));
  });
  app.use(errorHandler);

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const databaseResponse = await fetch(`${baseUrl}/database-error`);
    assert.equal(databaseResponse.status, 503);
    assert.deepEqual(await databaseResponse.json(), {
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "The database connection is unavailable. Please try again later.",
      },
    });

    const unexpectedResponse = await fetch(`${baseUrl}/unexpected-error`);
    assert.equal(unexpectedResponse.status, 500);
    assert.deepEqual(await unexpectedResponse.json(), {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      },
    });
  } finally {
    server.close();
    await once(server, "close");
    env.NODE_ENV = originalNodeEnv;
  }
});

test("logs development errors and stacks without database credentials", async () => {
  const originalNodeEnv = env.NODE_ENV;
  const originalConsoleError = console.error;
  const logged: string[] = [];
  env.NODE_ENV = "development";
  console.error = (...values: unknown[]) => logged.push(values.join(" "));

  const app = express();
  app.get("/error", (_request, _response, next) => {
    next(
      new Error(
        "failed to connect to postgresql://sample-user:sample-password@example.invalid/db",
      ),
    );
  });
  app.use(errorHandler);

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;

  try {
    await fetch(`http://127.0.0.1:${address.port}/error`);
    assert.match(logged.join("\n"), /API error:/);
    assert.match(logged.join("\n"), /Error: failed to connect/);
    assert.match(logged.join("\n"), /\[REDACTED_DATABASE_URL\]/);
    assert.doesNotMatch(logged.join("\n"), /sample-user|sample-password/);

    logged.length = 0;
    env.NODE_ENV = "production";
    await fetch(`http://127.0.0.1:${address.port}/error`);
    assert.deepEqual(logged, []);
  } finally {
    server.close();
    await once(server, "close");
    console.error = originalConsoleError;
    env.NODE_ENV = originalNodeEnv;
  }
});
