import { rateLimit } from "../middlewares/rateLimit.js";
import express from "express";
import { authenticate } from "../middlewares/auth.js";
import {
  createSubmission,
  runDirectCode,
  getSubmissionById,
  getUserSubmissions,
} from "../controllers/submission.js";

const router = express.Router();

router.use(authenticate);

router.post("/", rateLimit("submit", 15), createSubmission);
router.post("/run", rateLimit("run", 15), runDirectCode);
router.get("/user/me", getUserSubmissions);
router.get("/:id", getSubmissionById);

export default router;
