import jwt from "jsonwebtoken";
import type { JwtPayload } from "../types/auth.js";

const JWT_SECRET = process.env.JWT_SECRET!;

export const generateToken = (userId: string): string => {
  return jwt.sign({ userId }, JWT_SECRET, {expiresIn: "55m",});
};

export const verifyToken = (token: string) : JwtPayload => {
  return jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
};
