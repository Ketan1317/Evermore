import jwt from "jsonwebtoken";
import { createHash, randomUUID } from "node:crypto";
import { DeploymentConfigurationError } from "../config/production.js";

function signingKey(kind: "ACCESS" | "REFRESH") {
  const name = kind === "ACCESS" ? "JWT_ACCESS_SECRET" : "JWT_REFRESH_SECRET";
  const key = process.env[name];
  if (!key || key.trim().length < 32) throw new DeploymentConfigurationError(name + " must be at least 32 characters.");
  return key;
}

export function validateJwtConfiguration() {
  if (signingKey("ACCESS") === signingKey("REFRESH")) {
    throw new DeploymentConfigurationError("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different.");
  }
}

function readToken(token: string, type: "access" | "refresh") {
  const key = signingKey(type === "access" ? "ACCESS" : "REFRESH");
  const payload = jwt.verify(token, key, { algorithms: ["HS256"], issuer: "evermore", audience: "evermore" });
  if (typeof payload !== "object" || payload.type !== type || typeof payload.sub !== "string" ||
      typeof payload.jti !== "string" || typeof payload.sid !== "string" || typeof payload.exp !== "number") {
    throw new Error("Invalid session token");
  }
  return { userId: payload.sub, tokenId: payload.jti, sessionId: payload.sid, expiresAt: payload.exp * 1000 };
}

export function generateAccessToken(userId: string, sessionId: string = randomUUID()) {
  return jwt.sign({ type: "access", sid: sessionId }, signingKey("ACCESS"), {
    subject: userId, jwtid: randomUUID(), expiresIn: "15m", issuer: "evermore", audience: "evermore",
  });
}

export function generateRefreshToken(userId: string, sessionId: string = randomUUID()) {
  return jwt.sign({ type: "refresh", sid: sessionId }, signingKey("REFRESH"), {
    subject: userId, jwtid: randomUUID(), expiresIn: "7d", issuer: "evermore", audience: "evermore",
  });
}

export const verifyRefreshToken = (token: string) => readToken(token, "refresh");
export const verifyAccessToken = (token: string) => readToken(token, "access");

export function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
