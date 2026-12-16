import { pistonService } from "./services/execution/piston.service.js";
import "dotenv/config";
import http from "http";
import { randomUUID } from "node:crypto";
import { validateJwtConfiguration } from "./utils/jwt.js";
import { DeploymentConfigurationError, validateProduction } from "./config/production.js";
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

const PORT = Number(process.env.PORT || 3000);

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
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
      ((origin && origin !== (process.env.FRONTEND_URL || "http://localhost:5173")) ||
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
app.get("/ready/runner", async (_req, res) => {
  try {
    const { missing } = await pistonService.readiness();
    return res.status(missing.length ? 503 : 200).json({ status: missing.length ? "unavailable" : "ready", missing });
  } catch {
    return res.status(503).json({ status: "unavailable", message: "The runner did not respond." });
  }
});
app.use((_req, res) => res.status(404).json({ message: "This endpoint could not be found." }));
app.use(errorHandler);

// Startup procedure
let battleTimer: ReturnType<typeof setInterval> | undefined;
let cleanupTimer: ReturnType<typeof setInterval> | undefined;

async function startServer() {
  try {
    validateProduction("api");
    validateJwtConfiguration();
    const proxyHops = process.env.TRUST_PROXY_HOPS;
    if (proxyHops !== undefined) {
      if (!/^[0-3]$/.test(proxyHops)) throw new DeploymentConfigurationError("TRUST_PROXY_HOPS must be an integer from 0 to 3.");
      app.set("trust proxy", Number(proxyHops));
    }
    await connectPostgres();
    await connectDB();
    await ensureRedisServer();
    await initSocket(httpServer);
    if (process.env.START_WORKER !== "false") {
      startExecutionWorker();
    }

    battleTimer = setInterval(() => {
      void battleService.expireRunningBattles().catch(() => console.error("Battle expiry check failed"));
    }, 5000);
    cleanupTimer = setInterval(() => {
      void roomService.cleanupDeletedRooms().catch(() => console.error("Workspace cleanup scan failed"));
    }, 30_000);
    httpServer.listen(PORT, process.env.HOST || "127.0.0.1", () => {
      console.log("Evermore API listening", PORT);
    });
  } catch (err) {
    console.error("Evermore startup failed", err instanceof DeploymentConfigurationError ? err.message : err instanceof Error ? err.name : "Unknown error");
    process.exit(1);
  }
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
  } catch (err) {
    console.error("[Server] Error during shutdown:", err);
    process.exit(1);
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

startServer();

export { app, httpServer };
