import type { Request, Response } from "express";
import { battleService } from "../services/battle.service.js";
import { sanitizeBattle } from "../services/battle-response.js";

export const createBattle = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { stakeAmount, inviteUsername } = req.body ?? {};
    if (inviteUsername !== undefined && (typeof inviteUsername !== "string" || !/^[a-z0-9_]{3,24}$/i.test(inviteUsername))) {
      return res.status(400).json({ message: "Enter a valid username" });
    }
    const battle = await battleService.createBattle(userId, stakeAmount ?? 50, inviteUsername?.toLowerCase());

    return res.status(201).json(sanitizeBattle(battle));
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Failed to create battle" });
  }
};

export const matchmakeBattle = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { stakeAmount } = req.body;

    const battle = await battleService.findMatch(
      userId,
      stakeAmount ?? 50,
    );

    return res.json(sanitizeBattle(battle));
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Matchmaking failed" });
  }
};

export const joinBattle = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const id = String(req.params.id);

    const battle = await battleService.joinBattle(id, userId);
    return res.json(sanitizeBattle(battle));
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Failed to join battle" });
  }
};

export const getBattle = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const battle = await battleService.getBattle(id);
    if (!battle) return res.status(404).json({ message: "Battle not found" });

    const member = battle.participants.some(player => player.userId === req.userId);
    const preview = battle.status === "WAITING" && (!battle.invitedUserId || battle.invitedUserId === req.userId);
    if (!member && !preview) {
      return res.status(404).json({ message: "Battle not found" });
    }
    return res.json(sanitizeBattle(battle));
  } catch (err: any) {
    return res.status(404).json({ message: err?.message || "Battle not found" });
  }
};

export const getActiveBattles = async (_req: Request, res: Response) => {
  try {
    const battles = await battleService.getActiveBattles();
    return res.json(battles.filter(battle => battle.status === "WAITING").map(sanitizeBattle));
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Failed to fetch active battles" });
  }
};

export const cancelBattle = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const id = String(req.params.id);
    const cancelled = await battleService.cancelBattle(id, userId);
    return res.json({ success: true, battle: cancelled });
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Failed to cancel battle" });
  }
};

export const getUserBattles = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const battles = await battleService.getUserBattles(userId);
    return res.json(battles);
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Failed to get user battles" });
  }
};
