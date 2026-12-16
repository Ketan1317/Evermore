import "dotenv/config";
import http from "http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { validateJwtConfiguration } from "./utils/jwt.js";
import { DeploymentConfigurationError, validateProduction } from "./config/production.js";
import { frontendOrigins } from "./config/frontend-origins.js";
import { checkJudge0Startup, startupFailure, startupStep } from "./config/startup.js";
import express from "express";
import mongoose from "mongoose";
import prisma from "./config/prisma.js";
import { yjsService } from "./services/yjs.service.js";
import { errorHandler } from "./middlewares/error.js";
import cors from "cors";
import cookieParser from "cookie-parser";

import { connectDB, disconnectDB } from "./config/db.js";
import { connectPostgres, disconnectPostgres } from "./config/prisma.js";
import { ensureRedisServer, stopRedis } from "./config/redis.js";
import { startExecutionWorker, stopExecutionWorker } from "./services/execution/execution.worker.js";
import { judge0Service } from "./services/execution/judge0.service.js";
import { battleService } from "./services/battle.service.js";
import { roomService } from "./services/room.service.js";
import { initSocket, getIO } from "./sockets/socket.js";

// Routes
import authRouter from "./routes/auth.routes.js";
import protectedRouter from "./routes/protectedRoutes.js";
import roomRouter from "./routes/room.routes.js";
import battleRouter from "./routes/battle.routes.js";
import problemRouter from "./routes/problem.routes.js";
import submissionRouter from "./routes/submission.routes.js";
import messageRouter from "./routes/message.routes.js";
import aiRouter from "./routes/ai.routes.js";
import adminRouter from "./routes/admin.routes.js";

const app = express();
app.disable("x-powered-by");
const httpServer = http.createServer(app);

const PORT = Number(process.env.PORT || 10000);
const allowedOrigins = frontendOrigins();

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    exposedHeaders: ["X-Request-Id"],
  }),
);

app.use((req, res, next) => {
  const requestId = randomUUID();
  const started = performance.now();
  res.setHeader("X-Request-Id", requestId);
  res.on("finish", () => {
    if (["/health", "/ready", "/ready/runner"].includes(req.path) && res.statusCode < 400) return;
    console.info(JSON.stringify({
      event: "http_request", requestId, method: req.method,
      route: typeof req.route?.path === "string" ? req.baseUrl + req.route.path : "unmatched",
      status: res.statusCode, elapsedMs: Math.round(performance.now() - started),
    }));
  });
  next();
});
app.use(express.json({ limit: "320kb" }));
app.use(cookieParser());
app.use("/api", (req, res, next) => {
  const origin = req.get("origin");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      ((origin && !allowedOrigins.includes(origin)) ||
       (!origin && (req.cookies.accessToken || req.cookies.refreshToken)))) {
    return res.status(403).json({ message: "Request origin is not allowed" });
  }
  next();
});
app.use(express.urlencoded({ extended: true, limit: "320kb" }));

// Health check
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "evermore-backend",
    timestamp: new Date().toISOString(),
  });
});

// Mount modular API routes
app.use("/api/auth", authRouter);
app.use("/api/user", protectedRouter);
app.use("/api/rooms", roomRouter);
app.use("/api/battles", battleRouter);
app.use("/api/problems", problemRouter);
app.use("/api/submissions", submissionRouter);
app.use("/api/messages", messageRouter);
app.use("/api/ai", aiRouter);
app.use("/api/admin", adminRouter);

app.get("/ready", async (_req, res) => {
  try {
    await Promise.all([prisma.$queryRaw`SELECT 1`, ensureRedisServer()]);
    if (mongoose.connection.readyState !== 1) return res.status(503).json({ status: "unavailable" });
    return res.json({ status: "ready" });
  } catch {
    return res.status(503).json({ status: "unavailable" });
  }
});
let runnerCheck: { expires: number; result: Promise<{ missing: string[] } | null> } | undefined;
app.get("/ready/runner", async (_req, res) => {
  if (!runnerCheck || runnerCheck.expires <= Date.now()) {
    runnerCheck = { expires: Date.now() + 30_000, result: judge0Service.readiness().catch(() => null) };
  }
  const result = await runnerCheck.result;
  if (!result) {
    return res.status(503).json({ status: "unavailable", message: "The runner did not respond." });
  }
  const status = result.missing.length ? "unavailable" : "ready";
  return res.status(status === "ready" ? 200 : 503).json({ status, missing: result.missing });
});
app.use((_req, res) => res.status(404).json({ message: "This endpoint could not be found." }));
app.use(errorHandler);

// Startup procedure
let battleTimer: ReturnType<typeof setInterval> | undefined;
let cleanupTimer: ReturnType<typeof setInterval> | undefined;

async function startServer() {
  await startupStep("Configuration", () => {
    validateProduction("api");
    validateJwtConfiguration();
    if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
      throw new DeploymentConfigurationError("PORT must be an integer from 1 to 65535.");
    }
    const proxyHops = process.env.TRUST_PROXY_HOPS;
    if (proxyHops !== undefined) {
      if (!/^[0-3]$/.test(proxyHops)) throw new DeploymentConfigurationError("TRUST_PROXY_HOPS must be an integer from 0 to 3.");
      app.set("trust proxy", Number(proxyHops));
    }
  });
  await startupStep("PostgreSQL", connectPostgres);
  await startupStep("MongoDB", connectDB);
  await startupStep("Redis", ensureRedisServer);
  await checkJudge0Startup();
  await startupStep("WebSockets", () => initSocket(httpServer));
  if (process.env.START_WORKER !== "false") {
    await startupStep("Execution worker", () => once(startExecutionWorker(), "ready", { signal: AbortSignal.timeout(10_000) }));
  }

  await startupStep("HTTP", () => once(httpServer.listen(PORT, process.env.HOST || "0.0.0.0"), "listening"));
  console.info("[startup] Evermore API listening on port", PORT);
  battleTimer = setInterval(() => {
    void battleService.expireRunningBattles().catch(() => console.error("Battle expiry check failed"));
  }, 5000);
  cleanupTimer = setInterval(() => {
    void roomService.cleanupDeletedRooms().catch(() => console.error("Workspace cleanup scan failed"));
  }, 30_000);
}

// Graceful shutdown
const shutdown = async () => {
  console.log("\n[Server] Graceful shutdown initiated...");
  try {
    clearInterval(battleTimer);
    clearInterval(cleanupTimer);
    await getIO().close();
    await yjsService.flushAll();
    await stopExecutionWorker();
    await stopRedis();
    await disconnectDB();
    await disconnectPostgres();
    httpServer.close(() => {
      console.log("[Server] HTTP server closed.");
      process.exit(0);
    });
  } catch {
    console.error("[Server] Shutdown failed.");
    process.exit(1);
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

void startServer().catch(error => startupFailure("Evermore API", error));

export { app, httpServer };
