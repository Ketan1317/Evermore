import type { Request, Response, NextFunction } from "express";
import { verifyToken } from "../utils/jwt.js";

export const authenticate = (req: Request,res: Response,next: NextFunction,) => {
  const token = req.cookies.accessToken;
  if (!token) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  try {
    const payload = verifyToken(token);
    req.userId = payload.userId;
    next();
  } 
  catch {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }
};