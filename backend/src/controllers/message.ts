import type { Request, Response } from "express";
import { messageService } from "../services/message.service.js";

export const sendMessage = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const roomId = String(req.params.roomId);
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ message: "content is required" });
    }

    const message = await messageService.sendMessage({
      roomId,
      senderId: userId,
      content,
    });

    return res.status(201).json(message);
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Failed to send message" });
  }
};

export const getRoomMessages = async (req: Request, res: Response) => {
  try {
    const roomId = String(req.params.roomId);
    const { limit, before } = req.query;

    const messages = await messageService.getRoomMessages(
      roomId,
      req.userId!,
      limit ? parseInt(limit as string, 10) : 50,
      typeof before === "string" ? before : undefined,
    );

    return res.json(messages);
  } catch (err: any) {
    return res.status(404).json({ message: "Workspace history is unavailable" });
  }
};
