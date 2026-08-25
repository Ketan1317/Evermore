import express from "express";
import { authenticate } from "../middlewares/auth";
import prisma from "../config/prisma.js";
import type { Request, Response } from "express";

const router = express.Router();

router.get("/me", authenticate, async (req: Request, res: Response) => {
  const userId = req.userId;
  if (!userId) {
    return res.status(401).json({
      message: "User not Authenticated",
    });
  }
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    return res.status(404).json({
      message: "User not found",
    });
  }

  return res.json(user);
});

router.post("/logout", async (req: Request, res: Response) => {
  try {
    res.clearCookie("accessToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      path: "/",
    });

    return res.json({
      message: "Logged out successfully",
    });
  } catch (error) {
    return res.json({ message: error });
  }
});

export default router;
