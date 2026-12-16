import type { Request, Response, NextFunction } from "express";
import { authenticateSession, InvalidSessionError } from "../services/session.service.js";

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const authorization = req.get("authorization");
  const token: unknown = authorization?.startsWith("Bearer ") ? authorization.slice(7) : req.cookies?.accessToken;
  if (typeof token !== "string" || !token) return res.status(401).json({ message: "Sign in to continue" });
  try {
    req.userId = (await authenticateSession(token)).userId;
    next();
  } catch (error) {
    if (!(error instanceof InvalidSessionError)) return next(error);
    return res.status(401).json({ message: "Session has expired" });
  }
}
