import { submissionRepository } from "../../repositories/submission.repository.js";
import { problemRepository } from "../../repositories/problem.repository.js";
import { compareOutputs, executionFailure, normalizeOutput, type Verdict } from "./judge.js";
import { judge0Service, isExecutionLanguage } from "./judge0.service.js";
import prisma from "../../config/prisma.js";

export class SampleRunError extends Error {
  constructor(message: string, readonly status: 404 | 422) {
    super(message);
  }
}

export interface CreateSubmissionParams {
  userId: string;
  problemId: string;
  code: string;
  language: string;
  battleId?: string | null;
}

export interface RunTestCaseResult {
  testCaseIndex: number;
  input: string;
  expectedOutput: string;
  actualOutput: string;
  status: Verdict;
  executionTime?: number;
  memoryUsed?: number;
  error?: string;
}

export interface BattleRunResult {
  status: Verdict;
  runtime: number;
  memoryUsed: number;
  compileError?: string;
  runtimeError?: string;
  testCases: RunTestCaseResult[];
  passedCount: number;
  totalRunCount: number;
  totalTestCaseCount: number;
  runner?: {
    userId: string;
    username: string;
  };
}

export class ExecutionService {
  /**
   * Queue-based asynchronous submission into PostgreSQL
   */
  public async submitCode(params: CreateSubmissionParams & { requestKey?: string }) {
    const { userId, problemId, code, language, battleId, requestKey } = params;
    if (!isExecutionLanguage(language) || typeof code !== "string" || !code.trim() || code.length > 90_000) {
      throw new Error("Enter code under 90,000 characters in a supported language");
    }
    if (requestKey !== undefined && !/^[a-zA-Z0-9_-]{1,80}$/.test(requestKey)) throw new Error("Invalid request key");

    const problem = await problemRepository.findById(problemId);
    if (!problem || !problem.testCases.some(testCase => testCase.isHidden)) {
      throw new Error("This problem does not have a grading suite");
    }

    const judgeSpec = {
      source: code,
      timeLimitMs: problem.timeLimitMs,
      memoryLimitMb: problem.memoryLimitMb,
      cases: problem.testCases.map(({ input, expectedOutput }) => ({ input, expectedOutput })),
    };
    const data = { userId, problemId, code, language, battleId, requestKey, judgeSpec };
    const submission = requestKey
      ? await prisma.submission.upsert({
          where: { userId_requestKey: { userId, requestKey } },
          create: data, update: {},
          select: { id: true, status: true, problemId: true, battleId: true, registrationId: true, code: true, language: true },
        })
      : await prisma.submission.create({ data, select: { id: true, status: true, problemId: true, battleId: true, registrationId: true, code: true, language: true } });
    if (submission.problemId !== problemId || submission.battleId !== (battleId || null) ||
        submission.registrationId !== null || submission.code !== code || submission.language !== language) throw new Error("Request key was used for a different submission");
    return { id: submission.id, status: submission.status };
  }

  /**
   * Run Battle Test Cases: executes user code against sample test cases
   */
  public async runBattleTestCases(params: {
    problemId: string;
    code: string;
    language: string;
    customInput?: string;
    cancel?: AbortSignal;
    user?: { userId: string; username: string };
  }): Promise<BattleRunResult> {
    const { problemId, code, language, customInput, user, cancel } = params;

    const problem = await problemRepository.findPublicById(problemId);
    if (!problem) throw new SampleRunError("Problem not found.", 404);

    const examples = Array.isArray(problem.examples) ? problem.examples.flatMap(example => {
      if (!example || typeof example !== "object" || Array.isArray(example) ||
          typeof example.input !== "string" || typeof example.output !== "string") return [];
      return [{ input: example.input, expectedOutput: example.output }];
    }) : [];
    const cases = customInput !== undefined
      ? [{ input: customInput, expectedOutput: "" }]
      : (problem.testCases.length ? problem.testCases : examples).slice(0, 5);

    if (!cases.length) throw new SampleRunError("This problem has no public examples.", 422);
    let passedCount = 0;
    let runtime = 0;
    let memoryUsed = 0;
    let status: Verdict = "ACCEPTED";
    let compileError: string | undefined;
    const testCases: RunTestCaseResult[] = [];

    for (const [testCaseIndex, sample] of cases.entries()) {
      const result = await judge0Service.execute(language, code, sample.input, problem.timeLimitMs, problem.memoryLimitMb, cancel);
      const failure = executionFailure(result);
      const matches = customInput !== undefined || compareOutputs(result.stdout, sample.expectedOutput);
      const verdict = failure ?? (matches ? "ACCEPTED" : "WRONG_ANSWER");
      runtime += result.executionTime ?? 0;
      memoryUsed = Math.max(memoryUsed, result.memory ?? 0);
      if (verdict === "ACCEPTED") passedCount++;
      else if (status === "ACCEPTED") status = verdict;
      compileError ||= result.compileError || undefined;
      testCases.push({
        testCaseIndex, ...sample, status: verdict,
        actualOutput: normalizeOutput(result.stdout),
        executionTime: result.executionTime,
        memoryUsed: result.memory,
        error: failure ? result.compileError || result.stderr || failure.replaceAll("_", " ").toLowerCase() : undefined,
      });
      if (compileError) break;
    }
    return {
      status, runtime, memoryUsed, compileError, testCases, passedCount, runner: user,
      totalRunCount: testCases.length, totalTestCaseCount: cases.length,
    };
  }

  /**
   * Run direct code with custom stdin/stdout (used by Collaborative Workspace)
   */
  public async runDirectCode(language: string, code: string, stdin = "", cancel?: AbortSignal) {
    return await judge0Service.execute(language, code, stdin, 3000, 256, cancel);
  }

  public async getSubmissionById(submissionId: string, userId: string) {
    return await submissionRepository.findById(submissionId, userId);
  }

  public async getSubmissionsByUser(userId: string, problemId?: string) {
    return await submissionRepository.getByUser(userId, 20, problemId);
  }
}

export const executionService = new ExecutionService();
