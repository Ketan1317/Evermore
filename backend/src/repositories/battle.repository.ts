import type { Prisma } from "../../generated/prisma/client.js";
import prisma from "../config/prisma.js";

export class BattleRepository {
  async findById(id: string) {
    const battle = await prisma.battle.findUnique({
      where: { id },
      include: {
        problem: {
          include: {
            testCases: {
              where: { isHidden: false },
              orderBy: { order: "asc" },
            },
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                avatarUrl: true,
                rating: true,
              },
            },
          },
        },
        creator: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (battle?.problem && (!battle.problem.testCases || battle.problem.testCases.length === 0)) {
      if (Array.isArray(battle.problem.examples) && (battle.problem.examples as any[]).length > 0) {
        (battle.problem as any).testCases = (battle.problem.examples as any[]).map((ex: any, idx: number) => ({
          id: `ex-${idx}`,
          problemId: battle.problem!.id,
          input: ex.input,
          expectedOutput: ex.output,
          isHidden: false,
          order: idx,
        }));
      }
    }

    return battle;
  }

  async getActiveBattles() {
    return prisma.battle.findMany({
      where: {
        status: "WAITING", invitedUserId: null,
      },
      include: {
        problem: {
          select: {
            id: true,
            title: true,
            difficulty: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async createBattle(params: {
    creatorId: string;
    problemId: string;
    stakeAmount: number;
    maxPlayers?: number;
    timeLimitSeconds?: number;
    invitedUserId?: string;
  }, tx: Prisma.TransactionClient) {
    if (![0, 50, 100, 200].includes(params.stakeAmount)) throw new Error("Invalid stake");
    const creator = await tx.user.findUnique({ where: { id: params.creatorId } });
    if (!creator) throw new Error("Creator user not found");
    if (creator.coins < params.stakeAmount) {
      throw new Error(`Insufficient coins. You have ${creator.coins}, required: ${params.stakeAmount}`);
    }

    // Atomic deduction with balance check (prevents race conditions and negative balance)
    const deductResult = await tx.user.updateMany({
      where: {
        id: params.creatorId,
        coins: { gte: params.stakeAmount },
      },
      data: {
        coins: { decrement: params.stakeAmount },
        totalBattles: { increment: 1 },
      },
    });

    if (deductResult.count === 0) {
      throw new Error(`Insufficient coins. Required stake: ${params.stakeAmount}`);
    }

    // Create Battle
    const battle = await tx.battle.create({
      data: {
        creatorId: params.creatorId,
        invitedUserId: params.invitedUserId,
        problemId: params.problemId,
        stakeAmount: params.stakeAmount,
        maxPlayers: params.maxPlayers || 2,
        timeLimitSeconds: params.timeLimitSeconds || 900,
        status: "WAITING",
        participants: {
          create: {
            userId: params.creatorId,
            status: "WAITING",
            score: 0,
          },
        },
      },
      include: {
        problem: {
          include: {
            testCases: {
              where: { isHidden: false },
              orderBy: { order: "asc" },
            },
          },
        },
        participants: {
          include: {
            user: {
              select: { id: true, username: true, avatarUrl: true },
            },
          },
        },
      },
    });

    // Audit transaction
    if (params.stakeAmount > 0) await tx.coinTransaction.create({
      data: {
        userId: params.creatorId,
        amount: -params.stakeAmount,
        type: "BATTLE_STAKE",
        description: `Staked ${params.stakeAmount} coins for battle ${battle.id}`,
        battleId: battle.id,
      },
    });

    return battle;
  }

  async joinBattle(battleId: string, userId: string, tx: Prisma.TransactionClient) {
    const battle = await tx.battle.findUnique({
      where: { id: battleId },
      include: { participants: true },
    });

    if (!battle) throw new Error("Battle not found");
    if (battle.invitedUserId && battle.invitedUserId !== userId) throw new Error("This battle is invite-only");
    if (battle.status !== "WAITING") {
      throw new Error(`Cannot join battle in ${battle.status} state`);
    }
    if (battle.participants.length >= battle.maxPlayers) {
      throw new Error("Battle room is full");
    }
    if (battle.participants.some((p) => p.userId === userId)) {
      throw new Error("You have already joined this battle");
    }

    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("User not found");
    if (user.coins < battle.stakeAmount) {
      throw new Error(`Insufficient coins. You have ${user.coins}, required: ${battle.stakeAmount}`);
    }

    // Atomic deduction with balance check (prevents race conditions and negative balance)
    const deductResult = await tx.user.updateMany({
      where: {
        id: userId,
        coins: { gte: battle.stakeAmount },
      },
      data: {
        coins: { decrement: battle.stakeAmount },
        totalBattles: { increment: 1 },
      },
    });

    if (deductResult.count === 0) {
      throw new Error(`Insufficient coins. You have insufficient balance for required stake of ${battle.stakeAmount}`);
    }

    // Add participant
    await tx.battleParticipant.create({
      data: {
        battleId,
        userId,
        status: "READY",
      },
    });

    // Log transaction
    if (battle.stakeAmount > 0) await tx.coinTransaction.create({
      data: {
        userId,
        amount: -battle.stakeAmount,
        type: "BATTLE_STAKE",
        description: `Staked ${battle.stakeAmount} coins for battle ${battleId}`,
        battleId,
      },
    });

    // Check if room now full -> transition to RUNNING
    const updatedParticipantsCount = battle.participants.length + 1;
    let newStatus: "WAITING" | "RUNNING" = "WAITING";
    let startedAt: Date | null = null;

    if (updatedParticipantsCount >= battle.maxPlayers) {
      newStatus = "RUNNING";
      startedAt = new Date();
    }

    const updatedBattle = await tx.battle.update({
      where: { id: battleId, status: "WAITING" },
      data: {
        status: newStatus,
        startedAt: startedAt || undefined,
      },
      include: {
        problem: {
          include: {
            testCases: {
              where: { isHidden: false },
              orderBy: { order: "asc" },
            },
          },
        },
        participants: {
          include: {
            user: {
              select: { id: true, username: true, avatarUrl: true },
            },
          },
        },
      },
    });

    return updatedBattle;
  }

  async claimWin(battleId: string, winnerUserId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Battle" WHERE id = ${battleId} FOR UPDATE`;
      const battle = await tx.battle.findUnique({
        where: { id: battleId },
        include: { participants: true },
      });

      if (!battle) throw new Error("Battle not found");
      if (battle.status !== "RUNNING" || !battle.startedAt ||
          battle.startedAt.getTime() + battle.timeLimitSeconds * 1000 <= Date.now()) {
        throw new Error("Battle is not active");
      }
      if (battle.winnerId) {
        throw new Error("Battle already won by another player");
      }

      const opponent = battle.participants.find(player => player.userId !== winnerUserId);
      if (battle.participants.length !== 2 || !opponent || !battle.participants.some(player => player.userId === winnerUserId)) {
        throw new Error("User is not a participant in this battle");
      }

      const totalPot = battle.stakeAmount * battle.participants.length;

      // Update battle status to COMPLETED
      const updatedBattle = await tx.battle.update({
        where: { id: battleId, status: "RUNNING", winnerId: null },
        data: {
          status: "COMPLETED",
          winnerId: winnerUserId,
          endedAt: new Date(),
        },
        include: {
          problem: {
            include: {
              testCases: {
                where: { isHidden: false },
                orderBy: { order: "asc" },
              },
            },
          },
          participants: {
            include: {
              user: {
                select: { id: true, username: true, avatarUrl: true },
              },
            },
          },
        },
      });

      // Mark winner participant finished
      await tx.battleParticipant.updateMany({
        where: { battleId, userId: winnerUserId },
        data: {
          status: "FINISHED",
          rank: 1,
          finishedAt: new Date(),
        },
      });

      const winner = await tx.user.findUniqueOrThrow({ where: { id: winnerUserId } });
      const loser = await tx.user.findUniqueOrThrow({ where: { id: opponent.userId } });
      const expected = 1 / (1 + 10 ** ((loser.rating - winner.rating) / 400));
      const ratingChange = Math.round(32 * (1 - expected));
      await tx.user.update({
        where: { id: loser.id },
        data: { rating: { decrement: ratingChange } },
      });
      await tx.battleParticipant.update({
        where: { battleId_userId: { battleId, userId: loser.id } },
        data: { status: "FINISHED", rank: 2, finishedAt: new Date() },
      });
      await tx.user.update({
        where: { id: winnerUserId },
        data: {
          coins: { increment: totalPot },
          battlesWon: { increment: 1 },
          rating: { increment: ratingChange },
        },
      });

      // Log transaction
      if (totalPot > 0) await tx.coinTransaction.create({
        data: {
          userId: winnerUserId,
          amount: totalPot,
          type: "BATTLE_WIN",
          description: `Won ${totalPot} coins from battle ${battleId}`,
          battleId,
        },
      });

      return { battle: updatedBattle, potWon: totalPot };
    }, { timeout: 15000, maxWait: 10000 });
  }

  async cancelBattle(battleId: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Battle" WHERE id = ${battleId} FOR UPDATE`;
      const battle = await tx.battle.findUnique({
        where: { id: battleId },
      });

      if (!battle) throw new Error("Battle not found");
      if (battle.creatorId !== userId) {
        throw new Error("Only the battle creator can cancel the waiting lobby");
      }
      if (battle.status !== "WAITING") {
        throw new Error("Cannot cancel a battle that has already started or concluded");
      }

      await tx.battle.update({
        where: { id: battleId, status: "WAITING" },
        data: { status: "CANCELLED", endedAt: new Date() },
      });
      const creator = await tx.user.findUnique({
        where: { id: userId },
        select: { totalBattles: true },
      });

      // Refund stake to creator
      await tx.user.update({
        where: { id: userId },
        data: {
          coins: { increment: battle.stakeAmount },
          ...(creator && creator.totalBattles > 0 ? { totalBattles: { decrement: 1 } } : {}),
        },
      });

      // Record refund transaction before deleting battle row
      if (battle.stakeAmount > 0) await tx.coinTransaction.create({
        data: {
          userId,
          amount: battle.stakeAmount,
          type: "REFUND",
          description: `Refunded ${battle.stakeAmount} coins for closed waiting lobby`,
          battleId,
        },
      });

      return { id: battleId, status: "CANCELLED" };
    }, { timeout: 15000, maxWait: 10000 });
  }
  async expireBattle(battleId: string) {
    return prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "Battle" WHERE id = ${battleId} FOR UPDATE`;
      const battle = await tx.battle.findUnique({ where: { id: battleId }, include: { participants: true } });
      const endedAt = new Date();
      if (!battle || battle.status !== "RUNNING" || !battle.startedAt ||
          battle.startedAt.getTime() + battle.timeLimitSeconds * 1000 > endedAt.getTime()) return false;
      const changed = await tx.battle.updateMany({
        where: { id: battleId, status: "RUNNING", winnerId: null },
        data: { status: "COMPLETED", endedAt },
      });
      if (changed.count === 0) return false;
      if (battle.stakeAmount > 0) {
        for (const player of battle.participants) {
          await tx.user.update({
            where: { id: player.userId },
            data: { coins: { increment: battle.stakeAmount } },
          });
          await tx.coinTransaction.create({
            data: { userId: player.userId, battleId, amount: battle.stakeAmount, type: "REFUND", description: "Battle ended in a draw" },
          });
        }
      }
      await tx.battleParticipant.updateMany({
        where: { battleId },
        data: { status: "FINISHED", finishedAt: endedAt },
      });
      return true;
    });
  }

}

export const battleRepository = new BattleRepository();
