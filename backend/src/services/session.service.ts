import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { generateAccessToken, generateRefreshToken, tokenDigest, verifyAccessToken, verifyRefreshToken } from "../utils/jwt.js";

const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;

export class InvalidSessionError extends Error {
  constructor() { super("Session has expired"); }
}

function readSessionToken(token: string, verify: typeof verifyAccessToken) {
  try {
    return verify(token);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || (error instanceof Error && error.message === "Invalid session token")) {
      throw new InvalidSessionError();
    }
    throw error;
  }
}

export async function createSession(userId: string) {
  const id = randomUUID();
  const refreshToken = generateRefreshToken(userId, id);
  await prisma.session.create({
    data: { id, userId, refreshDigest: tokenDigest(refreshToken), expiresAt: new Date(Date.now() + SESSION_DURATION) },
  });
  return { accessToken: generateAccessToken(userId, id), refreshToken };
}

export async function authenticateSession(token: string) {
  const payload = readSessionToken(token, verifyAccessToken);
  if (!await sessionIsActive(payload.sessionId, payload.userId)) throw new InvalidSessionError();
  return payload;
}

export async function sessionIsActive(sessionId: string, userId: string) {
  const session = await prisma.session.findFirst({
    where: { id: sessionId, userId, expiresAt: { gt: new Date() } },
    select: { userId: true },
  });
  return Boolean(session);
}

export async function rotateSession(token: string) {
  const { userId, sessionId } = readSessionToken(token, verifyRefreshToken);
  const refreshToken = generateRefreshToken(userId, sessionId);
  const result = await prisma.session.updateMany({
    where: { id: sessionId, userId, refreshDigest: tokenDigest(token), expiresAt: { gt: new Date() } },
    data: { refreshDigest: tokenDigest(refreshToken) },
  });
  if (result.count !== 1) throw new InvalidSessionError();
  return { accessToken: generateAccessToken(userId, sessionId), refreshToken };
}

export async function revokeSession(refresh: unknown, access: unknown) {
  const identities = [];
  for (const [token, verify] of [[refresh, verifyRefreshToken], [access, verifyAccessToken]] as const) {
    if (typeof token !== "string") continue;
    try {
      const { sessionId, userId } = readSessionToken(token, verify);
      identities.push({ id: sessionId, userId });
    } catch (error) {
      if (!(error instanceof InvalidSessionError)) throw error;
    }
  }
  if (identities.length) await prisma.session.deleteMany({ where: { OR: identities } });
}

