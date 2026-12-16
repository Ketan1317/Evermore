import { withinQuota } from "../middlewares/rateLimit.js";
import { Server as HttpServer } from "http";
import { Server, Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createRedisConnection } from "../config/redis.js";
import { frontendOrigins } from "../config/frontend-origins.js";
import { authenticateSession, sessionIsActive } from "../services/session.service.js";
import { registerRoomHandlers } from "./room.socket.js";
import { registerChatHandlers } from "./chat.socket.js";
import { registerBattleHandlers } from "./battle.socket.js";
import { subscriber } from "../services/redis/subscriber.js";
import { CHANNELS } from "../services/redis/publisher.js";

let io: Server | null = null;

export const initSocket = async (httpServer: HttpServer): Promise<Server> => {
  if (io) return io;

  const allowedOrigins = frontendOrigins();
  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    transports: process.env.NODE_ENV === "production" ? ["websocket"] : ["websocket", "polling"],
    maxHttpBufferSize: 320 * 1024,
    allowRequest: (req, done) => {
      const origin = req.headers.origin;
      done(null, !origin || allowedOrigins.includes(origin));
    },
  });

  const pub = createRedisConnection("socket-adapter-publish");
  const sub = createRedisConnection("socket-adapter-subscribe");
  await Promise.all([pub.connect(), sub.connect()]);
  io.adapter(createAdapter(pub, sub));

  // --- Handshake Authentication Middleware ---
  io.use(async (socket: Socket, next) => {
    try {
      // 1. Try auth object
      let token = socket.handshake.auth?.token;

      // 2. Try headers / authorization
      if (!token && socket.handshake.headers.authorization) {
        const parts = socket.handshake.headers.authorization.split(" ");
        if (parts.length === 2 && parts[0] === "Bearer") {
          token = parts[1];
        }
      }

      // 3. Try cookies
      if (!token && socket.handshake.headers.cookie) {
        const cookieStr = socket.handshake.headers.cookie;
        const match = cookieStr.match(/(?:^|;\s*)accessToken=([^;]+)/);
        if (match && match[1]) {
          token = decodeURIComponent(match[1]);
        }
      }

      if (!token) {
        return next(new Error("Authentication required: token missing"));
      }

      const payload = await authenticateSession(token);
      socket.data.sessionId = payload.sessionId;
      socket.data.sessionExpiresAt = payload.expiresAt;
      if (!payload?.userId) {
        return next(new Error("Authentication failed: invalid token payload"));
      }

      socket.data.userId = payload.userId;
      next();
    } catch (err: any) {
      console.error("[Socket:Auth] Handshake rejected:", err?.message);
      return next(new Error("Authentication failed: invalid or expired token"));
    }
  });

  // --- Socket Connection Lifecycle ---
  io.on("connection", (socket: Socket) => {
    const userId = socket.data.userId;
    console.log(`[Socket] User connected: ${userId} (Socket: ${socket.id})`);

    // Deliver match and submission events to this user.
    socket.join(`user:${userId}`);

    const expiration = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.sessionExpiresAt - Date.now()));
    socket.once("disconnect", () => clearTimeout(expiration));
    socket.use(async (packet, next) => {
      const [event, payload, acknowledgement] = packet;
      if (typeof event !== "string" || !payload || typeof payload !== "object" || Array.isArray(payload) ||
          packet.length > 3 || (acknowledgement !== undefined && typeof acknowledgement !== "function")) {
        return next(new Error("Invalid event payload"));
      }
      try {
        if (!await sessionIsActive(socket.data.sessionId, userId)) return socket.disconnect(true);
        const heavy = ["workspace:run_code", "battle:run_tests", "battle:submit"].includes(event);
        if (!await withinQuota(heavy ? "socket-execution" : "socket-events", userId, heavy ? 20 : 180, heavy ? 60 : 10)) {
          return next(new Error("Too many requests"));
        }
        next();
      } catch {
        socket.disconnect(true);
      }
    });

    // Register modular feature handlers
    registerRoomHandlers(io!, socket);
    registerChatHandlers(io!, socket);
    registerBattleHandlers(io!, socket);

  });

  // Forward submission and match events across gateways.
  await subscriber.subscribe(CHANNELS.EXECUTION_COMPLETED, (data) => {
    if (!io) return;
    const { userId, battleId, submissionId, verdict, status, executionTime, passedCount, testCount, username } = data;
    io.local.to("user:" + userId).emit("execution:completed", { submissionId, status, verdict, executionTime, passedCount, testCount });
    if (battleId) {
      const result = {
        status: verdict, runtime: executionTime ?? 0, passedCount: passedCount ?? 0,
        totalCount: testCount ?? 0, runner: { userId, username },
      };
      io.local.to("user:" + userId).emit("battle:submit_result", result);
      io.local.to("battle:" + battleId).emit("battle:player_submission", { ...result, userId, username, verdict });
    }
  });

  await subscriber.subscribe(CHANNELS.BATTLE_EVENTS, (data) => {
    if (!io) return;
    if (data.type === "battle:invited" && typeof data.userId === "string") {
      io.local.to("user:" + data.userId).emit("battle:invited");
      return;
    }
    const { battleId, type, payload } = data;
    if (battleId) {
      io.local.to(`battle:${battleId}`).emit("battle:event", data);
      if (type === "battle:started") {
        io.local.to(`battle:${battleId}`).emit("battle:started", payload);
      } else if (type === "battle:winner") {
        io.local.to(`battle:${battleId}`).emit("battle:winner", payload);
      } else if (type === "battle:ended" || type === "battle:timeout") {
        io.local.to(`battle:${battleId}`).emit("battle:ended", payload || data);
      } else if (type === "battle:cancelled") {
        io.local.to(`battle:${battleId}`).emit("battle:cancelled", payload || data);
      }
    }
  });

  return io;
};

export const getIO = (): Server => {
  if (!io) throw new Error("Socket.IO has not been initialized");
  return io;
};
