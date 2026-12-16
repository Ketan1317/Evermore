import express from "express";
import { authenticate } from "../middlewares/auth.js";
import {
  createBattle,
  matchmakeBattle,
  joinBattle,
  getBattle,
  getActiveBattles,
  cancelBattle,
  getUserBattles,
} from "../controllers/battle.js";

const router = express.Router();

router.use(authenticate);
router.get("/active", getActiveBattles);
router.get("/:id", getBattle);

router.post("/", createBattle);
router.post("/matchmake", matchmakeBattle);
router.get("/user/me", getUserBattles);
router.post("/:id/join", joinBattle);
router.post("/:id/cancel", cancelBattle);

export default router;
