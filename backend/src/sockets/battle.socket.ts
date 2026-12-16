import { Socket, Server } from "socket.io";
import { battleService } from "../services/battle.service.js";
import { executionService } from "../services/execution/execution.service.js";
import { userRepository } from "../repositories/user.repository.js";
import { sanitizeBattle } from "../services/battle-response.js";

export const registerBattleHandlers = (io: Server, socket: Socket) => {
  const userId = socket.data.userId;

  // --- 1v1 Matchmaking ---
  socket.on(
    "battle:matchmake",
    async (data: { stakeAmount?: number }, callback?: (res: any) => void) => {
      try {
        const stake = data?.stakeAmount ?? 50;
        const battle = await battleService.findMatch(userId, stake);

        socket.join(`battle:${battle.id}`);
        socket.data.currentBattleRoom = battle.id;

        const isRunning = battle.status === "RUNNING";
        const safeBattle = sanitizeBattle(battle);

        if (callback) {
          callback({
            success: true,
            battleId: battle.id,
            status: battle.status,
            battle: safeBattle,
          });
        }

        if (isRunning) {
          io.to(`battle:${battle.id}`).emit("battle:started", {
            battleId: battle.id,
            battle: safeBattle,
          });
        } else {
          socket.emit("battle:waiting_for_opponent", {
            battleId: battle.id,
            battle: safeBattle,
          });
        }
      } catch (err: any) {
        console.error("[Socket:battle:matchmake] Error:", err?.message);
        if (callback) callback({ success: false, error: err?.message });
        socket.emit("battle:error", { message: err?.message });
      }
    },
  );

  // --- Join Battle Room ---
  socket.on(
    "battle:join",
    async (data: { battleId: string }, callback?: (res: any) => void) => {
      try {
        const { battleId } = data;
        if (!battleId) throw new Error("battleId is required");

        const battle = await battleService.getParticipantBattle(battleId, userId);
        if (!battle) throw new Error("Battle not found in PostgreSQL");

        const previousBattle = socket.data.currentBattleRoom;
        if (previousBattle && previousBattle !== battleId) await socket.leave("battle:" + previousBattle);
        await socket.join("battle:" + battleId);
        socket.data.currentBattleRoom = battleId;

        const user = await userRepository.findById(userId);

        io.to(`battle:${battleId}`).emit("battle:player_connected", {
          battleId,
          userId,
          username: user?.username,
          avatarUrl: user?.avatarUrl,
        });

        const safeBattle = sanitizeBattle(battle);

        if (callback) callback({ success: true, battle: safeBattle });
        socket.emit("battle:state", safeBattle);
      } catch (err: any) {
        console.error("[Socket:battle:join] Error:", err?.message);
        if (callback) callback({ success: false, error: err?.message });
        socket.emit("battle:error", { message: err?.message });
      }
    },
  );

  // --- Run Test Cases (LeetCode-style with hidden driver) ---
  socket.on(
    "battle:run_tests",
    async (
      data: {
        battleId: string;
        problemId: string;
        code: string;
        language: string;
        customInput?: string;
      },
      callback?: (res: any) => void,
    ) => {
      try {
        const { battleId, code, language, customInput } = data;
        if (!battleId || typeof code !== "string" || !code.trim() || typeof language !== "string") {
          throw new Error("Battle, code and language are required");
        }
        const battle = await battleService.getRunningBattle(battleId, userId);
        const problemId = battle.problemId;

        const user = await userRepository.findById(userId);
        const username = user?.username || "Player";

        const result = await executionService.runBattleTestCases({
          problemId,
          code,
          language,
          customInput,
          user: { userId, username },
        });

        // Broadcast player test result to room (or sender)
        socket.emit("battle:test_result", result);
        io.to(`battle:${battleId}`).emit("battle:player_progress", {
          userId,
          username,
          status: result.status,
          passedCount: result.passedCount,
          totalRunCount: result.totalRunCount,
        });

        if (callback) callback({ success: true, result });
      } catch (err: any) {
        console.error("[Socket:battle:run_tests] Error:", err?.message);
        if (callback) callback({ success: false, error: err?.message });
        socket.emit("battle:error", { message: err?.message });
      }
    },
  );

  // --- Submit Code in Battle (Evaluates against complete test suite; First to pass wins!) ---
  socket.on(
    "battle:submit",
    async (
      data: { battleId: string; code: string; language: string; requestKey?: string },
      callback?: (res: any) => void,
    ) => {
      try {
        const { battleId, code, language, requestKey } = data;
        if (!battleId || typeof code !== "string" || !code.trim() || typeof language !== "string") {
          throw new Error("battleId, problemId, code, and language are required");
        }

        const battle = await battleService.getRunningBattle(battleId, userId);
        const problemId = battle.problemId;

        const submission = await executionService.submitCode({ userId, battleId, problemId, code, language, requestKey });
        callback?.({ success: true, submissionId: submission.id });
      } catch (err: any) {
        console.error("[Socket:battle:submit] Error:", err?.message);
        if (callback) callback({ success: false, error: err?.message });
        socket.emit("battle:error", { message: err?.message });
      }
    },
  );

  socket.on("battle:timeout", async (data: { battleId: string }, callback?: (res: any) => void) => {
    try {
      const battle = await battleService.getParticipantBattle(data.battleId, userId);
      const updated = await battleService.checkTimeout(battle.id);
      callback?.({ success: true, status: updated?.status ?? battle.status });
    } catch {
      callback?.({ success: false, error: "Battle is unavailable" });
    }
  });

  // --- Forfeit Battle ---
  socket.on("battle:forfeit", async (data: { battleId: string }, callback?: (res: any) => void) => {
    try {
      const { battleId } = data;
      if (!battleId) return;

      const battle = await battleService.getRunningBattle(battleId, userId);
      const opponent = battle.participants.find(player => player.userId !== userId);
      if (!opponent) return callback?.({ success: false, error: "Opponent is unavailable" });
      const result = await battleService.claimWin(battleId, opponent.userId, "OPPONENT_FORFEIT");
      callback?.({ success: true, winnerId: opponent.userId, potWon: result.potWon });
    } catch (err: any) {
      console.error("[Socket:battle:forfeit] Error:", err?.message);
      if (callback) callback({ success: false, error: err?.message });
    }
  });

  // --- Cancel Waiting Battle (refund creator) ---
  socket.on("battle:cancel_waiting", async (data: { battleId: string }, callback?: (res: any) => void) => {
    try {
      const { battleId } = data;
      if (!battleId) return;

      const cancelled = await battleService.cancelBattle(battleId, userId);
      io.to(`battle:${battleId}`).emit("battle:cancelled", {
        battleId,
        status: "CANCELLED",
        message: "Lobby cancelled by host. Coins refunded.",
      });

      if (callback) callback({ success: true, battle: cancelled });
    } catch (err: any) {
      console.error("[Socket:battle:cancel_waiting] Error:", err?.message);
      if (callback) callback({ success: false, error: err?.message });
    }
  });
};
