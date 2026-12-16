import { Socket, Server } from "socket.io";
import { messageService } from "../services/message.service.js";

export const registerChatHandlers = (io: Server, socket: Socket) => {
  const userId = socket.data.userId;

  socket.on(
    "chat:send",
    async (
      data: { roomId: string; content: string },
      callback?: (res: any) => void,
    ) => {
      try {
        const { roomId, content } = data;
        if (!roomId || data.roomId !== socket.data.currentWorkspaceRoom || !content) {
          throw new Error("roomId and content are required");
        }

        const message = await messageService.sendMessage({
          roomId,
          senderId: userId,
          content,
        });

        // Broadcast to everyone in the workspace room
        io.to(`workspace:${roomId}`).emit("chat:message", message);

        if (callback) callback({ success: true, message });
      } catch (err: any) {
        console.error("[Socket:chat:send] Error:", err?.message);
        if (callback) callback({ success: false, error: err?.message });
      }
    },
  );

  socket.on(
    "chat:history",
    async (
      data: { roomId: string; limit?: number; before?: string },
      callback?: (res: any) => void,
    ) => {
      try {
        const { roomId, limit = 50, before } = data;
        const messages = await messageService.getRoomMessages(
          roomId,
          userId,
          limit,
          before,
        );
        if (callback) callback({ success: true, messages });
      } catch (err: any) {
        if (callback) callback({ success: false, error: err?.message });
      }
    },
  );
};
