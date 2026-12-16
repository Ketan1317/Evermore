import mongoose from "mongoose";
import { randomInt } from "node:crypto";
import { WorkspaceRoom, type IWorkspaceRoom } from "../models/mongo/workspace.model.js";

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(randomInt(chars.length));
  }
  return code;
}

export class WorkspaceRepository {
  async createRoom(params: {
    name: string;
    creatorId: string;
    language?: string;
    problemId?: string;
    starterCode?: string;
  }): Promise<IWorkspaceRoom> {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await WorkspaceRoom.create({
          name: params.name, roomCode: generateRoomCode(), creatorId: params.creatorId,
          problemId: params.problemId, language: params.language || "javascript", codeSnapshot: params.starterCode || "",
          members: [{ userId: params.creatorId, role: "OWNER", joinedAt: new Date() }],
        });
      } catch (error) {
        if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
      }
    }
    throw new Error("Could not reserve a workspace code");
  }

  async findById(identifier: string): Promise<IWorkspaceRoom | null> {
    if (typeof identifier !== "string" || !identifier) return null;
    const clean = identifier.trim();
    if (mongoose.isValidObjectId(clean)) {
      const doc = await WorkspaceRoom.findOne({ _id: clean, deletedAt: null });
      if (doc) return doc;
    }
    return WorkspaceRoom.findOne({ roomCode: clean.toUpperCase(), deletedAt: null });
  }

  async findByRoomCode(roomCode: string): Promise<IWorkspaceRoom | null> {
    if (!roomCode) return null;
    const clean = roomCode.trim().toUpperCase();
    const doc = await WorkspaceRoom.findOne({ roomCode: clean, deletedAt: null });
    if (doc) return doc;
    if (mongoose.isValidObjectId(clean)) {
      return WorkspaceRoom.findOne({ _id: clean, deletedAt: null });
    }
    return null;
  }

  async addMember(identifier: string, userId: string, role: "OWNER" | "MEMBER" = "MEMBER") {
    const room = await this.findById(identifier);
    if (!room) throw new Error("Room not found");
    if (room.members.some(member => member.userId === userId)) {
      return WorkspaceRoom.findOneAndUpdate(
        { _id: room._id, deletedAt: null, members: { $elemMatch: { userId, leftAt: { $ne: null } } } },
        { $set: { "members.$.leftAt": null, "members.$.joinedAt": new Date() } },
        { returnDocument: "after" },
      );
    }
    return WorkspaceRoom.findOneAndUpdate(
      { _id: room._id, deletedAt: null, "members.userId": { $ne: userId } },
      { $push: { members: { userId, role, joinedAt: new Date(), leftAt: null } } },
      { returnDocument: "after" },
    );
  }

  async updateCodeSnapshot(identifier: string, code: string, language?: string) {
    const room = await this.findById(identifier);
    if (!room) return null;
    const update: any = { codeSnapshot: code };
    if (language) update.language = language;
    return WorkspaceRoom.findByIdAndUpdate(room._id, update, { returnDocument: "after" });
  }

  async updateWhiteboard(roomId: string, snapshot: { __tldrawJson: string }, revision: number) {
    return WorkspaceRoom.findOneAndUpdate(
      { _id: roomId, deletedAt: null, ...(revision === 0
        ? { $or: [{ whiteboardRevision: 0 }, { whiteboardRevision: { $exists: false } }] }
        : { whiteboardRevision: revision }) },
      { $set: { whiteboardSnapshot: snapshot }, $inc: { whiteboardRevision: 1 } },
      { returnDocument: "after" },
    );
  }

  async updateProblem(identifier: string, problemId: string, starterCode?: string) {
    const room = await this.findById(identifier);
    if (!room) return null;
    const update: any = { problemId };
    if (starterCode !== undefined) update.codeSnapshot = starterCode;
    return WorkspaceRoom.findByIdAndUpdate(room._id, update, { returnDocument: "after" });
  }
}

export const workspaceRepository = new WorkspaceRepository();
