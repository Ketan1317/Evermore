import { rateLimit } from "../middlewares/rateLimit.js";
import express from "express";
import { authenticate } from "../middlewares/auth.js";
import {
  createRoom,
  joinRoom,
  getRoom,
  updateRoom,
  getUserRooms,
  deleteRoom,
} from "../controllers/room.js";

const router = express.Router();

router.use(authenticate);

router.post("/", rateLimit("workspace-create", 10), createRoom);
router.post("/join", rateLimit("workspace-invites", 12), joinRoom);
router.get("/user/me", getUserRooms);
router.get("/:id", getRoom);
router.put("/:id", updateRoom);
router.delete("/:id", deleteRoom);

export default router;
