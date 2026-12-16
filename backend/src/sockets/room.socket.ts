import { Socket, Server } from "socket.io";
import { roomService, COMMON_STARTER_CODES } from "../services/room.service.js";
import { yjsService } from "../services/yjs.service.js";
import { userRepository } from "../repositories/user.repository.js";
import { workspaceLockService } from "../services/redis/lock.service.js";
import { executionService } from "../services/execution/execution.service.js";

interface WorkspacePresence {
  userId: string;
  username: string;
  avatarUrl?: string;
  color: string;
}

async function workspacePresence(io: Server, roomId: string) {
  const sockets = await io.in("workspace:" + roomId).fetchSockets();
  const users = new Map<string, WorkspacePresence>();
  for (const socket of sockets) {
    const member = socket.data.workspacePresence as WorkspacePresence | undefined;
    if (member) users.set(member.userId, member);
  }
  return Array.from(users.values());
}

async function publishPresence(io: Server, roomId: string) {
  const people = await workspacePresence(io, roomId);
  io.to("workspace:" + roomId).emit("presence:update", people);
  return people;
}

const COLLABORATOR_COLORS = [
  "#6366f1", // Indigo
  "#10b981", // Emerald
  "#f59e0b", // Amber
  "#ef4444", // Rose
  "#06b6d4", // Cyan
  "#8b5cf6", // Violet
  "#ec4899", // Pink
  "#f97316", // Orange
];

function getConsistentColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % COLLABORATOR_COLORS.length;
  return COLLABORATOR_COLORS[index]!;
}

export const registerRoomHandlers = (io: Server, socket: Socket) => {
  const userId = socket.data.userId;
  const joined = (roomId: unknown) =>
    typeof roomId === "string" &&
    roomId === socket.data.currentWorkspaceRoom &&
    socket.rooms.has("workspace:" + roomId);

  // --- Join Collaborative Workspace ---
  socket.on("workspace:join", async (data: { roomId: string }, callback?: (res: any) => void) => {
    try {
      const { roomId } = data;
      if (!roomId) throw new Error("Room ID required");

      const room = await roomService.getRoom(roomId, userId);
      const user = await userRepository.findById(userId);
      const userColor = getConsistentColor(userId);
      const codeState = await yjsService.state(room.id, room.codeSnapshot ?? "");

      const canonicalRoomId = room.id;
      const previousRoom = socket.data.currentWorkspaceRoom;
      if (previousRoom && previousRoom !== canonicalRoomId) {
        await socket.leave("workspace:" + previousRoom);
        await publishPresence(io, previousRoom);
      }
      await socket.join("workspace:" + canonicalRoomId);
      socket.data.currentWorkspaceRoom = canonicalRoomId;
      socket.data.workspacePresence = {
        userId, username: user?.username || "Collaborator", avatarUrl: user?.avatarUrl || undefined, color: userColor,
      } satisfies WorkspacePresence;
      const presenceList = await publishPresence(io, canonicalRoomId);

      // Check current execution lock status
      const lockStatus = await workspaceLockService.getLockStatus(canonicalRoomId);

      if (callback) {
        callback({
          success: true,
          room,
          presence: presenceList,
          userColor,
          codeState,
          lockStatus,
          whiteboardSnapshot: room?.whiteboardSnapshot || null,
        });
      }

      socket.emit("workspace:lock_status", lockStatus);

      // Send initial whiteboard state to joining client if available
      if (room?.whiteboardSnapshot) {
        socket.emit("whiteboard:init", room.whiteboardSnapshot);
      }
    } catch (err: any) {
      console.error("[Socket:workspace:join] Error:", err?.message);
      if (callback) callback({ success: false, error: err?.message });
    }
  });

  socket.on("workspace:leave", async (data: { roomId?: string }) => {
    if (!joined(data?.roomId) || !data.roomId) return;
    const roomId = data.roomId;
    delete socket.data.currentWorkspaceRoom;
    delete socket.data.workspacePresence;
    await socket.leave("workspace:" + roomId);
    await publishPresence(io, roomId).catch(() => console.error("Workspace presence update failed"));
  });

  socket.on("presence:cursor", (data: { roomId?: string; cursor?: { lineNumber?: number; column?: number } }) => {
    if (!joined(data?.roomId) || !Number.isInteger(data.cursor?.lineNumber) || !Number.isInteger(data.cursor?.column)) return;
    const member = socket.data.workspacePresence as WorkspacePresence | undefined;
    if (!member) return;
    socket.to("workspace:" + data.roomId).emit("presence:cursor_update", { ...member, cursor: data.cursor });
  });

  socket.on("presence:get_room", async (data: { roomId?: string }, reply?: (result: unknown) => void) => {
    if (!joined(data?.roomId) || !data.roomId) return reply?.({ success: false });
    try { reply?.({ success: true, presence: await workspacePresence(io, data.roomId) }); }
    catch { reply?.({ success: false }); }
  });

  // --- Synchronize Language Selection with Standard Starter Code ---
  socket.on(
    "workspace:change_language",
    async (
      data: { roomId: string; language: string; starterCode?: string; forceReset?: boolean },
      callback?: (res: any) => void,
    ) => {
      try {
        const { roomId, language } = data;
        if (!joined(roomId) || !Object.hasOwn(COMMON_STARTER_CODES, language)) {
          throw new Error("Workspace or language is unavailable");
        }
        const room = await roomService.getRoom(roomId, userId);
        await roomService.updateRoom(room.id, userId, { language });

        const socketRoom = `workspace:${roomId}`;
        io.to(socketRoom).emit("workspace:language_changed", {
          language,
          changedBy: userId,
        });

        if (callback) callback({ success: true, language });
      } catch (err: any) {
        console.error("[Socket:workspace:change_language] Error:", err);
        if (callback) callback({ success: false, message: err.message });
      }
    },
  );

  // --- Exclusive Code Execution: Run Code with custom stdin/stdout ---
  socket.on(
    "workspace:run_code",
    async (
      data: {
        roomId: string;
        code: string;
        language: string;
        stdin?: string;
      },
      callback?: (res: any) => void,
    ) => {
      const { roomId, code, language, stdin = "" } = data;
      if (!joined(roomId) || typeof code !== "string" || !code.trim() || typeof language !== "string") {
        if (callback) callback({ success: false, message: "Missing required parameters" });
        return;
      }

      const room = await roomService.getRoom(roomId, userId).catch(() => null);
      if (!room) return callback?.({ success: false, message: "Workspace not found" });
      const user = await userRepository.findById(userId);
      const username = user?.username || "Collaborator";

      // 1. Acquire exclusive lock so only ONE user executes at a time
      const lock = await workspaceLockService.acquireLock(roomId, { userId, username }).catch(() => null);
      if (!lock) return callback?.({ success: false, message: "Execution is temporarily unavailable" });
      if (!lock.acquired) {
        const holderName = lock.holder?.username || "Another collaborator";
        const errMsg = `Code execution in progress by ${holderName}. Please wait.`;
        if (callback) callback({ success: false, message: errMsg });
        socket.emit("workspace:execution_error", { message: errMsg });
        return;
      }

      const socketRoom = `workspace:${roomId}`;

      let failed = false;
      const cancel = new AbortController();
      const renew = setInterval(() => {
        void workspaceLockService.renewLock(roomId, lock.lease).then(held => {
          if (!held) cancel.abort();
        }).catch(() => cancel.abort());
      }, 10_000);
      try {
        io.to(socketRoom).emit("workspace:execution_status", {
          state: "Running",
          isLocked: true,
          runner: { userId, username },
        });

        if (room.problemId) {
          const result = await executionService.runBattleTestCases({
            problemId: room.problemId, code, language, customInput: stdin || undefined,
            user: { userId, username }, cancel: cancel.signal,
          });
          const output = {
            stdout: result.testCases.map((sample, number) => (
              "Case " + (number + 1) + " · " + sample.status.replaceAll("_", " ").toLowerCase() +
              "\nExpected: " + (stdin ? "custom input" : sample.expectedOutput) +
              "\nOutput: " + sample.actualOutput + (sample.error ? "\n" + sample.error : "")
            )).join("\n\n"),
            stderr: "", compileError: result.compileError ?? "",
            exitCode: result.status === "ACCEPTED" ? 0 : 1, runtime: result.runtime, runner: { userId, username },
          };
          io.to(socketRoom).emit("workspace:execution_result", output);
          callback?.({ success: true });
        } else {
          const result = await executionService.runDirectCode(language, code, stdin, cancel.signal);
          io.to(socketRoom).emit("workspace:execution_result", {
            stdout: result.stdout, compileError: result.compileError,
            stderr: result.stderr || (result.timedOut ? "Time limit exceeded." :
              result.memoryLimitExceeded ? "Memory limit exceeded." : ""),
            exitCode: result.code, runtime: result.executionTime ?? 0, runner: { userId, username },
          });
          callback?.({ success: true });
        }
      } catch (err: any) {
        console.error("[Socket:workspace:run_code] Execution failure:", err);
        failed = true;
        if (callback) callback({ success: false, message: err.message || "Execution error" });
      } finally {
        clearInterval(renew);
        await workspaceLockService.releaseLock(roomId, lock.lease).catch(() => console.error("Workspace lock release failed"));
        io.to(socketRoom).emit("workspace:execution_status", {
          state: failed ? "Failed" : "Completed",
          isLocked: false,
        });
      }
    },
  );

  socket.on("workspace:code_delta", async (data: { roomId?: string; update?: Uint8Array }) => {
    if (!joined(data?.roomId) || !data.roomId || !(data.update instanceof Uint8Array) || data.update.byteLength > 120_000) return;
    try {
      const room = await roomService.getRoom(data.roomId, userId);
      await yjsService.apply(room.id, room.codeSnapshot ?? "", data.update);
      socket.to("workspace:" + room.id).emit("workspace:code_delta", { roomId: room.id, update: data.update });
    } catch {
      socket.emit("workspace:sync_error", { message: "Could not sync this edit" });
    }
  });

  socket.on("whiteboard:update", (data: { roomId?: string; changes?: object }) => {
    if (!data?.roomId || !joined(data.roomId) || !data.changes) return;
    socket.to("workspace:" + data.roomId).emit("whiteboard:update", { changes: data.changes });
  });

  socket.on("whiteboard:save_snapshot", async (data: {
    roomId: string; snapshot?: { __tldrawJson: string }; revision: number;
  }, reply?: (result: { success: boolean; revision?: number; conflict?: boolean }) => void) => {
    try {
      if (!joined(data?.roomId) || typeof data.snapshot?.__tldrawJson !== "string" ||
          data.snapshot.__tldrawJson.length > 240_000 || !Number.isSafeInteger(data.revision) || data.revision < 0) {
        return reply?.({ success: false });
      }
      const room = await roomService.getRoom(data.roomId, userId);
      const updated = await roomService.saveWhiteboardSnapshot(room.id, data.snapshot, data.revision);
      if (!updated) return reply?.({ success: false, conflict: true });
      const revision = updated.whiteboardRevision;
      socket.to("workspace:" + room.id).emit("whiteboard:saved", { revision });
      reply?.({ success: true, revision });
    } catch {
      reply?.({ success: false });
    }
  });

  socket.on("whiteboard:request_init", async (data: { roomId: string }, reply?: (result: unknown) => void) => {
    try {
      if (!joined(data?.roomId)) return reply?.({ success: false });
      const room = await roomService.getRoom(data.roomId, userId);
      reply?.({ success: true, snapshot: room.whiteboardSnapshot, revision: room.whiteboardRevision ?? 0 });
    } catch {
      reply?.({ success: false });
    }
  });

  socket.on("disconnect", () => {
    const roomId = socket.data.currentWorkspaceRoom;
    if (roomId) void publishPresence(io, roomId).catch(() => console.error("Workspace presence update failed"));
  });
};
