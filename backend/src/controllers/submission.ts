import { isExecutionLanguage, RunnerUnavailableError } from "../services/execution/piston.service.js";
import type { Request, Response } from "express";
import { executionService } from "../services/execution/execution.service.js";

export const createSubmission = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { problemId, code, language, battleId } = req.body;

    if (battleId !== undefined || typeof problemId !== "string" || typeof code !== "string" || !code.trim() || code.length > 100_000 || typeof language !== "string") {
      return res.status(400).json({ message: "problemId, code, and language are required" });
    }

    const submission = await executionService.submitCode({
      userId,
      problemId,
      code,
      language,
      requestKey: req.get("idempotency-key"),
    });

    return res.status(202).json(submission);
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Submission failed" });
  }
};

export const runDirectCode = async (req: Request, res: Response) => {
  try {
    const { language, code, stdin = "" } = req.body;

    if (!isExecutionLanguage(language) || typeof code !== "string" || !code.trim() || code.length > 100_000 || typeof stdin !== "string" || stdin.length > 100_000) {
      return res.status(400).json({ message: "Choose a supported language and enter code. Code and input must be under 100,000 characters." });
    }

    const result = await executionService.runDirectCode(language, code, stdin);
    return res.json(result);
  } catch (err: any) {
    if (err instanceof RunnerUnavailableError) throw err;
    return res.status(500).json({ message: "Could not run the program. Try again." });
  }
};

export const getSubmissionById = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const submission = await executionService.getSubmissionById(id, req.userId!);
    if (!submission) return res.status(404).json({ message: "Submission not found" });

    return res.json(submission);
  } catch (err: any) {
    return res.status(404).json({ message: err?.message || "Submission not found" });
  }
};

export const getUserSubmissions = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const problemId = req.query.problemId;
    if (problemId !== undefined && (typeof problemId !== "string" || !problemId || problemId.length > 80)) {
      return res.status(400).json({ message: "Choose a valid problem." });
    }
    const submissions = await executionService.getSubmissionsByUser(userId, problemId);
    return res.json(submissions);
  } catch (err: any) {
    return res.status(500).json({ message: err?.message || "Failed to fetch submissions" });
  }
};
