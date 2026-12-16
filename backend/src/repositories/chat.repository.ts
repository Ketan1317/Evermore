import { isValidObjectId } from "mongoose";
import { ChatMessage, type IChatMessage } from "../models/mongo/chat.model.js";

export class ChatRepository {
  async saveMessage(params: {
    roomId: string;
    senderId: string;
    senderName: string;
    senderAvatar?: string;
    content: string;
  }): Promise<IChatMessage> {
    return ChatMessage.create({
      roomId: params.roomId,
      senderId: params.senderId,
      senderName: params.senderName,
      senderAvatar: params.senderAvatar,
      content: params.content,
    });
  }

  async getMessages(roomIds: string[], limit: number, before?: string): Promise<IChatMessage[]> {
    const pageSize = Number.isInteger(limit) ? Math.max(1, Math.min(limit, 100)) : 50;
    const boundary = before && isValidObjectId(before)
      ? await ChatMessage.findOne({ _id: before, roomId: { $in: roomIds }, deletedAt: null }).select("createdAt")
      : null;
    const legacy = before && !boundary ? new Date(before) : undefined;
    const messages = await ChatMessage.find({
      roomId: { $in: roomIds },
      deletedAt: null,
      ...(boundary ? {
        $or: [{ createdAt: { $lt: boundary.createdAt } },
          { createdAt: boundary.createdAt, _id: { $lt: boundary._id } }],
      } : legacy && Number.isFinite(legacy.getTime()) ? { createdAt: { $lt: legacy } } : {}),
    }).sort({ createdAt: -1, _id: -1 }).limit(pageSize);
    return messages.reverse();
  }

  async deleteMessage(messageId: string, senderId: string) {
    return ChatMessage.findOneAndUpdate(
      { _id: messageId, senderId },
      { deletedAt: new Date() },
      { returnDocument: "after" },
    );
  }
}

export const chatRepository = new ChatRepository();
