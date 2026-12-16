import type { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { userRepository } from "../repositories/user.repository.js";
import { sessionIsActive, createSession, revokeSession, rotateSession, InvalidSessionError } from "../services/session.service.js";

import { verifyAccessToken } from "../utils/jwt.js";

export async function getSessionUser(token: unknown) {
  if (typeof token !== "string") return null;
  let identity: ReturnType<typeof verifyAccessToken>;
  try {
    identity = verifyAccessToken(token);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || (error instanceof Error && error.message === "Invalid session token")) return null;
    throw error;
  }
  if (!await sessionIsActive(identity.sessionId, identity.userId)) return null;
  const account = await userRepository.findById(identity.userId);
  if (!account) return null;
  const { passwordHash: _hash, ...user } = account;
  return user;
}

const DAY = 24 * 60 * 60 * 1000;
export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const };

export function setSessionCookies(res: Response, session: { accessToken: string; refreshToken: string }) {
  res.cookie("accessToken", session.accessToken, { ...cookieOptions, maxAge: 15 * 60 * 1000, path: "/" });
  res.cookie("refreshToken", session.refreshToken, { ...cookieOptions, maxAge: 7 * DAY, path: "/api/auth" });
}

function clearSessionCookies(res: Response) {
  res.clearCookie("accessToken", { ...cookieOptions, path: "/" });
  res.clearCookie("refreshToken", { ...cookieOptions, path: "/api/auth" });
}

export async function manualRegisterController(req: Request, res: Response) {
  const { username, email, password, name } = req.body ?? {};
  if (typeof username !== "string" || !/^[a-z0-9_]{3,24}$/i.test(username.trim()) ||
      typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72 ||
      (name !== undefined && (typeof name !== "string" || name.trim().length > 80))) {
    return res.status(400).json({ message: "Use a valid email, a 3–24 character username, and a password of at least 8 characters." });
  }

  const normalizedUsername = username.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const { passwordHash: _hash, ...user } = await userRepository.create({
      username: normalizedUsername,
      email: normalizedEmail,
      name: name?.trim() || normalizedUsername,
      passwordHash: await bcrypt.hash(password, 12),
    });
    setSessionCookies(res, await createSession(user.id));
    return res.status(201).json({ user });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return res.status(409).json({ message: "That email or username is already in use." });
    }
    throw error;
  }
}

export async function manualLoginController(req: Request, res: Response) {
  const { identifier, password } = req.body ?? {};
  if (typeof identifier !== "string" || !identifier.trim() || identifier.length > 254 ||
      typeof password !== "string" || !password || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ message: "Enter your email or username and password." });
  }

  const account = await userRepository.findByIdentifier(identifier.trim().toLowerCase());
  if (!account?.passwordHash || !await bcrypt.compare(password, account.passwordHash)) {
    return res.status(401).json({ message: "Invalid email, username or password." });
  }
  const { passwordHash: _hash, ...user } = account;
  setSessionCookies(res, await createSession(user.id));
  return res.json({ user });
}

export async function refreshTokenController(req: Request, res: Response) {
  const token: unknown = req.cookies?.refreshToken;
  if (typeof token !== "string") return res.status(401).json({ message: "Session has expired" });
  try {
    setSessionCookies(res, await rotateSession(token));
    return res.status(204).end();
  } catch (error) {
    if (!(error instanceof InvalidSessionError)) throw error;
    return res.status(401).json({ message: "Session has expired" });
  }
}

export async function logoutController(req: Request, res: Response) {
  await revokeSession(req.cookies?.refreshToken, req.cookies?.accessToken);
  clearSessionCookies(res);
  return res.status(204).end();
}
