import { WorkspaceRoom } from "../models/mongo/workspace.model.js";
import { YjsSnapshot } from "../models/mongo/snapshot.model.js";
import { WhiteboardSnapshot } from "../models/mongo/snapshot.model.js";
import { CollaborationHistory, type ICollaborationHistory } from "../models/mongo/history.model.js";

export class SnapshotRepository {
  async saveYjsSnapshot(roomId: string, documentState: string, version: number) {
    if (!await WorkspaceRoom.exists({ _id: roomId, deletedAt: null })) return;
    await YjsSnapshot.updateOne({ roomId }, { $setOnInsert: { roomId, documentState, version } }, { upsert: true })
      .catch(error => {
        if (!error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
      });
    await YjsSnapshot.updateOne({ roomId, version: { $lt: version } }, { $set: { documentState, version } });
  }

  async getYjsSnapshot(roomId: string) {
    return YjsSnapshot.findOne({ roomId });
  }

  // --- Whiteboard / tldraw Snapshots in MongoDB ---
  async saveWhiteboardSnapshot(roomId: string, shapes: any, lastModifiedBy?: string) {
    return WhiteboardSnapshot.findOneAndUpdate(
      { roomId },
      {
        roomId,
        shapes,
        lastModifiedBy,
        $inc: { schemaVersion: 1 },
      },
      { upsert: true, returnDocument: "after" },
    );
  }

  async getWhiteboardSnapshot(roomId: string) {
    return WhiteboardSnapshot.findOne({ roomId });
  }

  // --- Collaboration History in MongoDB ---
  async logActivity(params: {
    roomId: string;
    userId: string;
    username: string;
    action: ICollaborationHistory["action"];
    metadata?: Record<string, any>;
  }) {
    return CollaborationHistory.create({
      roomId: params.roomId,
      userId: params.userId,
      username: params.username,
      action: params.action,
      metadata: params.metadata || {},
      timestamp: new Date(),
    });
  }

  async getActivityHistory(roomId: string, limit = 50) {
    return CollaborationHistory.find({ roomId }).sort({ timestamp: -1 }).limit(limit);
  }
}

export const snapshotRepository = new SnapshotRepository();
