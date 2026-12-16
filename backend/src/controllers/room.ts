import type { Request, Response } from "express";
import { roomService } from "../services/room.service.js";
import { getIO } from "../sockets/socket.js";

export const createRoom = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { name, language } = req.body;

    if (typeof name !== "string" || !name.trim() || name.trim().length > 80) {
      return res.status(400).json({ message: "Room name is required" });
    }

    const room = await roomService.createRoom({
      name: name.trim(),
      creatorId: userId,
      language,
    });

    return res.status(201).json(room);
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Failed to create room" });
  }
};

export const joinRoom = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { roomCode: identifier } = req.body;
    if (!identifier) {
      return res.status(400).json({ message: "Workspace code is required" });
    }

    const room = await roomService.joinRoom(identifier, userId);
    return res.json(room);
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Failed to join room" });
  }
};

export const getRoom = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const id = String(req.params.id);

    const room = await roomService.getRoom(id, userId);
    return res.json(room);
  } catch (err: any) {
    return res.status(404).json({ message: err?.message || "Room not found" });
  }
};

export const updateRoom = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const id = String(req.params.id);
    const { language, name, problemId } = req.body ?? {};

    const updated = await roomService.updateRoom(id, userId, {
      language,
      name,
      problemId,
    });
    if (!updated) return res.status(404).json({ message: "Workspace not found" });
    if (problemId !== undefined) {
      getIO().to("workspace:" + updated.id).emit("workspace:problem_changed", { problemId: updated.problemId });
    }

    return res.json(updated);
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Failed to update room" });
  }
};

export const getUserRooms = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const rooms = await roomService.getUserRooms(userId);
    return res.json(rooms);
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Failed to fetch user rooms" });
  }
};

export const deleteRoom = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const id = String(req.params.id);

    const deleted = await roomService.deleteRoom(id, userId);

    try {
      const io = getIO();
      io.to(`workspace:${deleted.id}`).emit("workspace:deleted", { roomId: deleted.id });
      if (deleted.roomCode) {
        io.to(`workspace:${deleted.roomCode}`).emit("workspace:deleted", { roomId: deleted.id });
      }
    } catch {
      // Socket.IO may not be initialized in isolated test runs
    }

    return res.json({ success: true, id: deleted.id });
  } catch (err: any) {
    const status = err?.status || 500;
    return res.status(status).json({ message: err?.message || "Failed to delete workspace" });
  }
};
