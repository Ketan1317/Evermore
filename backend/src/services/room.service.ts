import { problemRepository } from "../repositories/problem.repository.js";
import { yjsService } from "./yjs.service.js";
import { workspaceRepository } from "../repositories/workspace.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { WorkspaceRoom, type IWorkspaceRoom } from "../models/mongo/workspace.model.js";
import { ChatMessage } from "../models/mongo/chat.model.js";
import { CollaborationHistory } from "../models/mongo/history.model.js";
import { YjsSnapshot, WhiteboardSnapshot } from "../models/mongo/snapshot.model.js";

export const COMMON_STARTER_CODES: Record<string, string> = {
  javascript: `// Evermore Collaborative Code Editor
function main() {
    console.log("Hello from Evermore Collaborative Workspace!");
}

main();
`,
  typescript: `// Evermore Collaborative Code Editor
function greet(name: string): string {
    return \`Hello, \${name}! Welcome to Evermore.\`;
}

console.log(greet("Developer"));
`,
  python: `# Evermore Collaborative Code Editor
def main():
    print("Hello from Evermore Collaborative Workspace!")

if __name__ == "__main__":
    main()
`,
  java: `// Evermore Collaborative Code Editor
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Evermore Collaborative Workspace!");
    }
}
`,
  cpp: `// Evermore Collaborative Code Editor
#include <iostream>

int main() {
    std::cout << "Hello from Evermore Collaborative Workspace!" << std::endl;
    return 0;
}
`,
  c: `// Evermore Collaborative Code Editor
#include <stdio.h>

int main() {
    printf("Hello from Evermore Collaborative Workspace!\\n");
    return 0;
}
`,
  go: `// Evermore Collaborative Code Editor
package main

import "fmt"

func main() {
    fmt.Println("Hello from Evermore Collaborative Workspace!")
}
`,
};

export class RoomService {
  /**
   * Create a pure collaborative workspace room in MongoDB
   */
  public async createRoom(params: {
    name: string;
    creatorId: string;
    language?: string;
    problemId?: string;
  }): Promise<IWorkspaceRoom> {
    const { name, creatorId, language = "javascript", problemId } = params;

    const creator = await userRepository.findById(creatorId);
    if (!creator) throw new Error("Creator user not found");

    const starter = COMMON_STARTER_CODES[language] || COMMON_STARTER_CODES.javascript;

    const room = await workspaceRepository.createRoom({
      name,
      creatorId,
      language,
      starterCode: starter,
    });

    return room;
  }

  /**
   * Find workspace room by ID in MongoDB
   */
  public async getRoom(roomId: string, userId: string): Promise<IWorkspaceRoom> {
    const room = await workspaceRepository.findById(roomId);
    if (!room || (room.creatorId !== userId && !room.members.some(member => member.userId === userId && !member.leftAt))) {
      throw new Error("Workspace not found");
    }
    return room;
  }

  /**
   * Find workspace room by 6-char room code in MongoDB
   */
  public async getRoomByCode(roomCode: string): Promise<IWorkspaceRoom | null> {
    return workspaceRepository.findByRoomCode(roomCode);
  }

  /**
   * Update workspace room details in MongoDB
   */
  public async updateRoom(
    roomId: string,
    userId: string,
    data: { language?: string; name?: string; problemId?: string | null },
  ): Promise<IWorkspaceRoom | null> {
    const room = await this.getRoom(roomId, userId);
    if ((data.name !== undefined || data.problemId !== undefined) && room.creatorId !== userId) {
      throw new Error("Only the workspace owner can change its settings");
    }

    const update: typeof data = {};
    if (data.language) {
      if (!Object.hasOwn(COMMON_STARTER_CODES, data.language)) throw new Error("Unsupported language");
      update.language = data.language;
    }
    if (data.problemId !== undefined) {
      if (data.problemId !== null && (typeof data.problemId !== "string" || !await problemRepository.findPublicById(data.problemId))) {
        throw new Error("Problem not found");
      }
      update.problemId = data.problemId;
    }
    if (data.name) update.name = data.name;

    return WorkspaceRoom.findOneAndUpdate({ _id: room._id, deletedAt: null }, update, { returnDocument: "after" });
  }

  /**
   * Get all workspace rooms a user is part of
   */
  public async getUserRooms(userId: string): Promise<IWorkspaceRoom[]> {
    return WorkspaceRoom.find({
      deletedAt: null,
      $or: [{ creatorId: userId }, { members: { $elemMatch: { userId, leftAt: null } } }],
    }).select("-codeSnapshot -whiteboardSnapshot").sort({ updatedAt: -1 }).limit(100);
  }

  /**
   * Join workspace room
   */
  public async joinRoom(roomId: string, userId: string): Promise<IWorkspaceRoom> {
    const user = await userRepository.findById(userId);
    if (!user) throw new Error("User not found");

    if (typeof roomId !== "string" || !/^[A-Z2-9]{6}$/i.test(roomId.trim())) throw new Error("Enter a valid workspace code");
    const room = await workspaceRepository.findByRoomCode(roomId);
    if (!room) throw new Error("Room not found");

    const isMember = room.members.some(member => member.userId === userId && !member.leftAt);
    if (!isMember) {
      await workspaceRepository.addMember(roomId, userId, "MEMBER");
    }

    return this.getRoom(room.id, userId);
  }

  /**
   * Snapshot editor code to MongoDB
   */
  public async saveCodeSnapshot(roomId: string, code: string, language?: string): Promise<void> {
    await workspaceRepository.updateCodeSnapshot(roomId, code, language);
  }

  /**
   * Snapshot whiteboard state to MongoDB
   */
  async saveWhiteboardSnapshot(roomId: string, data: { __tldrawJson: string }, revision: number) {
    return workspaceRepository.updateWhiteboard(roomId, data, revision);
  }

  /**
   * Delete a workspace room and its associated MongoDB records (owner only)
   */
  public async deleteRoom(
    roomId: string,
    userId: string,
  ): Promise<{ id: string; roomCode: string }> {
    const room = await workspaceRepository.findById(roomId);
    if (!room) {
      const err: any = new Error("Workspace not found");
      err.status = 404;
      throw err;
    }

    const isOwner =
      room.creatorId === userId ||
      room.members.some((m) => m.userId === userId && m.role === "OWNER");

    if (!isOwner) {
      const err: any = new Error("Only the workspace creator can delete this workspace");
      err.status = 403;
      throw err;
    }

    await WorkspaceRoom.updateOne({ _id: room._id }, { deletedAt: new Date() });
    await this.cleanupRoom(room).catch(() => console.error("Workspace cleanup will retry", room.id));
    return { id: room.id, roomCode: room.roomCode };
  }

  async cleanupDeletedRooms() {
    const pending = await WorkspaceRoom.find({ deletedAt: { $ne: null }, cleanupCompletedAt: null }).limit(25);
    for (const room of pending) {
      await this.cleanupRoom(room).catch(() => console.error("Workspace cleanup failed", room.id));
    }
  }

  private async cleanupRoom(room: IWorkspaceRoom) {
    await yjsService.forget(room.id);
    const roomId = { $in: [room.id, room.roomCode] };
    await Promise.all([
      ChatMessage.deleteMany({ roomId }),
      CollaborationHistory.deleteMany({ roomId }),
      YjsSnapshot.deleteMany({ roomId }),
      WhiteboardSnapshot.deleteMany({ roomId }),
    ]);
    await WorkspaceRoom.updateOne({ _id: room._id }, { cleanupCompletedAt: new Date(), codeSnapshot: "", whiteboardSnapshot: null });
  }

}

export const roomService = new RoomService();
