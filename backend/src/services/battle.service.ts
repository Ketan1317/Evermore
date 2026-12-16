import type { Prisma } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";
import { battleRepository } from "../repositories/battle.repository.js";
import { problemRepository } from "../repositories/problem.repository.js";
import { CHANNELS, publisher } from "./redis/publisher.js";
import { sanitizeBattle } from "./battle-response.js";

function validateStake(amount: number) {
  if (![0, 50, 100, 200].includes(amount)) throw new Error("Choose a free match or a stake of 50, 100 or 200 coins");
}

async function lockMatchmaking(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(18234001)`;
}

function activeBattle(tx: Prisma.TransactionClient, userId: string) {
  return tx.battle.findFirst({
    where: { status: { in: ["WAITING", "RUNNING"] }, participants: { some: { userId } } },
    include: { participants: true },
    orderBy: { createdAt: "desc" },
  });
}

async function publishBattle(type: string, battleId: string, payload: object) {
  await publisher.publish(CHANNELS.BATTLE_EVENTS, { type, battleId, payload });
}

async function publishStart(battleId: string) {
  const battle = await battleRepository.findById(battleId);
  if (battle?.status === "RUNNING") {
    await publishBattle("battle:started", battleId, { battleId, battle: sanitizeBattle(battle), startedAt: battle.startedAt });
  }
}

export const battleService = {
  getBattle: (battleId: string) => battleRepository.findById(battleId),
  getActiveBattles: () => battleRepository.getActiveBattles(),

  async createBattle(creatorId: string, stakeAmount = 50, inviteUsername?: string) {
    validateStake(stakeAmount);
    const problem = await problemRepository.getRandomProblem();
    if (!problem) throw new Error("No graded problems are available");
    const result = await prisma.$transaction(async tx => {
      await lockMatchmaking(tx);
      const active = await activeBattle(tx, creatorId);
      if (active) return active;
      const invite = inviteUsername ? await tx.user.findUnique({ where: { username: inviteUsername }, select: { id: true } }) : null;
      if (inviteUsername && (!invite || invite.id === creatorId)) throw new Error("Enter another player’s username");
      const battle = await battleRepository.createBattle({ creatorId, problemId: problem.id, stakeAmount, invitedUserId: invite?.id }, tx);
      return battle;
    }, { timeout: 10000 });
    if (result.invitedUserId && result.status === "WAITING") {
      await publisher.publish(CHANNELS.BATTLE_EVENTS, { type: "battle:invited", userId: result.invitedUserId })
        .catch(() => console.error("Could not publish match invitation", result.id));
    }
    return result;

  },

  async joinBattle(battleId: string, userId: string) {
    const battle = await prisma.$transaction(async tx => {
      await lockMatchmaking(tx);
      const active = await activeBattle(tx, userId);
      if (active?.id === battleId) return active;
      if (active) throw new Error("Finish or leave your current battle first");
      return battleRepository.joinBattle(battleId, userId, tx);
    }, { timeout: 10000 });
    if (battle.status === "RUNNING") await publishStart(battle.id);
    return battle;
  },

  async findMatch(userId: string, stakeAmount = 50) {
    validateStake(stakeAmount);
    const problem = await problemRepository.getRandomProblem();
    if (!problem) throw new Error("No graded problems are available");
    const result = await prisma.$transaction(async tx => {
      await lockMatchmaking(tx);
      const active = await activeBattle(tx, userId);
      if (active) return { battle: active, joined: false };
      const player = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { rating: true } });
      const waiting = await tx.battle.findMany({
        where: { status: "WAITING", stakeAmount, invitedUserId: null, creatorId: { not: userId } },
        include: { creator: { select: { rating: true } } },
        orderBy: { createdAt: "asc" }, take: 100,
      });
      const match = waiting.find(candidate => {
        const seconds = (Date.now() - candidate.createdAt.getTime()) / 1000;
        return Math.abs(candidate.creator.rating - player.rating) <= 100 + Math.floor(seconds / 15) * 50;
      });
      if (match) return { battle: await battleRepository.joinBattle(match.id, userId, tx), joined: true };
      return { battle: await battleRepository.createBattle({ creatorId: userId, problemId: problem.id, stakeAmount }, tx), joined: false };
    }, { timeout: 10000 });
    if (result.joined) await publishStart(result.battle.id);
    return result.battle;
  },

  async getParticipantBattle(battleId: string, userId: string) {
    if (typeof battleId !== "string" || !battleId || battleId.length > 80) throw new Error("Battle not found");
    const battle = await battleRepository.findById(battleId);
    if (!battle || !battle.participants.some(player => player.userId === userId)) throw new Error("Battle not found");
    return battle;
  },

  async getRunningBattle(battleId: string, userId: string) {
    const battle = await this.getParticipantBattle(battleId, userId);
    if (battle.status !== "RUNNING" || !battle.startedAt ||
        battle.startedAt.getTime() + battle.timeLimitSeconds * 1000 <= Date.now()) {
      throw new Error("This battle is no longer accepting attempts");
    }
    return battle;
  },

  async claimWin(battleId: string, winnerId: string, reason = "ACCEPTED") {
    const result = await battleRepository.claimWin(battleId, winnerId);
    await publishBattle("battle:winner", battleId, { battleId, winnerId, potWon: result.potWon, reason });
    return result;
  },

  async settleAcceptedSubmission(submissionId: string) {
    const submission = await prisma.submission.findUnique({
      where: { id: submissionId },
      select: { battleId: true, userId: true, problemId: true, verdict: true },
    });
    if (!submission?.battleId || submission.verdict !== "ACCEPTED") return;
    const battle = await battleRepository.findById(submission.battleId);
    if (!battle || battle.status !== "RUNNING" || battle.problemId !== submission.problemId ||
        !battle.participants.some(player => player.userId === submission.userId)) return;
    try {
      await this.claimWin(battle.id, submission.userId);
    } catch (error) {
      const latest = await battleRepository.findById(battle.id);
      if (latest?.status === "RUNNING" && latest.startedAt &&
          latest.startedAt.getTime() + latest.timeLimitSeconds * 1000 > Date.now()) throw error;
    }
  },

  async cancelBattle(battleId: string, userId: string) {
    const result = await battleRepository.cancelBattle(battleId, userId);
    await publishBattle("battle:cancelled", battleId, { battleId, status: result.status });
    return result;
  },

  getUserBattles(userId: string) {
    return prisma.battle.findMany({
      where: { OR: [{ participants: { some: { userId } } }, { invitedUserId: userId, status: "WAITING" }] },
      select: {
        id: true, status: true, creatorId: true, stakeAmount: true, winnerId: true, maxPlayers: true,
        timeLimitSeconds: true, startedAt: true, endedAt: true, createdAt: true,
        creator: { select: { id: true, username: true, avatarUrl: true } },
        problem: { select: { id: true, title: true, difficulty: true } },
        participants: { include: { user: { select: { id: true, username: true, avatarUrl: true } } } },
      },
      orderBy: { createdAt: "desc" }, take: 100,
    }).then(battles => battles.map(battle => battle.status === "WAITING" || battle.status === "CANCELLED"
      ? { ...battle, problem: null } : battle));
  },

  async checkTimeout(battleId: string) {
    if (await battleRepository.expireBattle(battleId)) {
      await publishBattle("battle:ended", battleId, { battleId, status: "COMPLETED", reason: "TIME_EXPIRED" });
    }
    return battleRepository.findById(battleId);
  },

  async expireRunningBattles() {
    const now = Date.now();
    const [running, stale] = await Promise.all([
      prisma.battle.findMany({
        where: { status: "RUNNING", startedAt: { not: null } },
        select: { id: true, startedAt: true, timeLimitSeconds: true },
      }),
      prisma.battle.findMany({
        where: { status: "WAITING", createdAt: { lte: new Date(now - 15 * 60 * 1000) } },
        select: { id: true, creatorId: true }, take: 50,
      }),
    ]);
    for (const battle of running) {
      if (battle.startedAt && battle.startedAt.getTime() + battle.timeLimitSeconds * 1000 <= now) {
        await this.checkTimeout(battle.id);
      }
    }
    for (const lobby of stale) {
      await this.cancelBattle(lobby.id, lobby.creatorId).catch(() => {});
    }
  },
};
