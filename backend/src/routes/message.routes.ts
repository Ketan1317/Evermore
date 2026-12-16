import { rateLimit } from "../middlewares/rateLimit.js";
import express from "express";
import { authenticate } from "../middlewares/auth.js";
import { sendMessage, getRoomMessages } from "../controllers/message.js";

const router = express.Router({ mergeParams: true });

router.use(authenticate);

router.post("/:roomId/messages", rateLimit("messages", 40), sendMessage);
router.get("/:roomId/messages", getRoomMessages);

export default router;
