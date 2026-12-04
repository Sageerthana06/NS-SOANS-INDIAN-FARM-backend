import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error.middleware.js";
import apiRouter from "./routes/index.js";
import healthRouter from "./routes/health.routes.js";

const app = express();

app.use(helmet());
const allowedOrigins = [
  env.FRONTEND_ORIGIN,
  ...(env.NODE_ENV === "production"
    ? []
    : [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:4174",
        "http://127.0.0.1:4174",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
      ]),
].filter((origin): origin is string => Boolean(origin));

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error("Origin is not allowed by CORS."));
  },
  credentials: true,
}));
app.use(express.json({ limit: "12mb" }));
app.use("/api/v1", apiRouter);
app.use("/api", healthRouter);
app.use(errorHandler);

export default app;
