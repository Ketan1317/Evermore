import { authenticate } from "../middlewares/auth.js";
import { rateLimit } from "../middlewares/rateLimit.js";
import express from "express";
import { getProblems, getProblemById, runProblem } from "../controllers/problem.js";

const router = express.Router();

router.get("/", getProblems);
router.get("/:id", getProblemById);

router.post("/:id/run", authenticate, rateLimit("sample-run", 15), runProblem);

export default router;
