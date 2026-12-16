import { roomService } from "./room.service.js";
import { chatRepository } from "../repositories/chat.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { type IChatMessage } from "../models/mongo/chat.model.js";

export class MessageService {
  /**
   * Save a chat message in MongoDB
   */
  public async createMessage(params: {
    roomId: string;
    senderId: string;
    content: string;
  }): Promise<IChatMessage> {
    const { roomId, senderId, content } = params;

    if (typeof content !== "string" || !content.trim() || content.length > 2000) {
      throw new Error("Enter a message under 2,000 characters");
    }
    const room = await roomService.getRoom(roomId, senderId);
    const sender = await userRepository.findById(senderId);
    if (!sender) throw new Error("Sender not found");

    return chatRepository.saveMessage({
      roomId: room.id,
      senderId,
      senderName: sender.name || sender.username,
      senderAvatar: sender.avatarUrl || undefined,
      content,
    });
  }

  /**
   * Overloaded sendMessage for backward compatibility
   */
  public async sendMessage(
    roomIdOrParams: string | { roomId: string; senderId: string; content: string },
    senderId?: string,
    content?: string,
  ): Promise<IChatMessage> {
    if (typeof roomIdOrParams === "object") {
      return this.createMessage(roomIdOrParams);
    }
    return this.createMessage({
      roomId: roomIdOrParams,
      senderId: senderId!,
      content: content!,
    });
  }

  /**
   * Get messages from MongoDB for a workspace room
   */
  public async getRoomMessages(roomId: string, userId: string, limit = 50, before?: string) {
    const room = await roomService.getRoom(roomId, userId);
    return chatRepository.getMessages([room.id, room.roomCode], limit, before);
  }
}

export const messageService = new MessageService();
