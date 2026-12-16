import { catalogResult } from "../services/catalog-cache.js";
import type { Request, Response } from "express";
import { problemRepository } from "../repositories/problem.repository.js";
import { starterCode } from "../services/execution/driver.service.js";
import { executionService, SampleRunError } from "../services/execution/execution.service.js";
import { isExecutionLanguage } from "../services/execution/piston.service.js";

function filter(value: unknown) {
  return typeof value === "string"
    ? value.trim().slice(0, 100) || undefined
    : undefined;
}

function pageNumber(value: unknown, fallback: number, maximum: number) {
  const parsed = typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(parsed)
    ? Math.max(1, Math.min(maximum, parsed))
    : fallback;
}

export async function getProblems(req: Request, res: Response) {
  const difficulty = filter(req.query.difficulty)?.toUpperCase();
  if (
    difficulty &&
    difficulty !== "EASY" &&
    difficulty !== "MEDIUM" &&
    difficulty !== "HARD"
  ) {
    return res.status(400).json({ message: "Choose Easy, Medium or Hard." });
  }
  return res.json(
    await problemRepository.list({
      difficulty:
        difficulty === "EASY" ||
        difficulty === "MEDIUM" ||
        difficulty === "HARD"
          ? difficulty
          : undefined,
      topic: filter(req.query.topic),
      tag: filter(req.query.tag),
      search: filter(req.query.search),
      page: pageNumber(req.query.page, 1, 1000),
      pageSize: pageNumber(req.query.limit, 30, 100),
    }),
  );
}

export async function getProblemById(req: Request, res: Response) {
  const problem = await problemRepository.findPublicById(String(req.params.id));
  if (!problem) return res.status(404).json({ message: "Problem not found" });
  const { driverCode: _driver, hiddenMain: _main, ...safe } = problem;
  return res.json({
    ...safe,
    starterCode: starterCode(problem.starterCode),
  });
}

export async function runProblem(req: Request, res: Response) {
  const { code, language, customInput } = req.body ?? {};
  if (!isExecutionLanguage(language)) return res.status(400).json({ message: "Choose a supported language." });
  if (typeof code !== "string" || !code.trim() || code.length > 100_000) {
    return res.status(400).json({ message: "Enter between 1 and 100,000 characters of code." });
  }
  if (customInput !== undefined && (typeof customInput !== "string" || customInput.length > 100_000)) {
    return res.status(400).json({ message: "Custom input must be text with at most 100,000 characters." });
  }
  try {
    return res.json(await executionService.runBattleTestCases({
      problemId: String(req.params.id), code, language, customInput,
    }));
  } catch (error) {
    if (error instanceof SampleRunError) return res.status(error.status).json({ message: error.message });
    throw error;
  }
}
