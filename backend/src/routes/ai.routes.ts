import { rateLimit } from "../middlewares/rateLimit.js";
import express from "express";
import { authenticate } from "../middlewares/auth.js";
import { getAIAssistance } from "../controllers/ai.js";

const router = express.Router();

router.use(authenticate, rateLimit("assistant", 10));
router.post("/problems/:problemId", getAIAssistance);
router.post("/workspaces/:roomId", getAIAssistance);

export default router;
