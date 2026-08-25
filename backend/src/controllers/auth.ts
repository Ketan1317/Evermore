import type { Request, Response } from "express";
import { generateToken } from "../utils/jwt.js";

export const oauthSuccessController = async (req: Request, res: Response) => {
  try {
    const user = req.user as {
      id: string;
    };

    if (!user?.id) {
      return res.status(401).json({ message: "Authentication failed" });
    }

    const accessToken = generateToken(user.id);

    res.cookie("accessToken", accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 55 * 60 * 1000,
      path: "/",
    });

    return res.redirect(
      `${process.env.FRONTEND_URL}/oauth/success?token=${encodeURIComponent(accessToken)}`,
    );
  } catch (error) {
    console.error("OAuth success error:", error);
    return res.status(500).json({ message: "Authentication failed" });
  }
};
