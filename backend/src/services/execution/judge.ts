import { isDeepStrictEqual } from "node:util";
import type { ExecutionResult } from "../../types/execution.js";
import { judge0Service } from "./judge0.service.js";

export type Verdict = "ACCEPTED" | "WRONG_ANSWER" | "COMPILE_ERROR" | "RUNTIME_ERROR" | "TIME_LIMIT" | "MEMORY_LIMIT" | "INTERNAL_ERROR";

export interface JudgeSpec {
  source: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  cases: { input: string; expectedOutput: string }[];
}

export function normalizeOutput(output: string) {
  return output.replace(/\r\n?/g, "\n").split("\n").map(line => line.trimEnd()).join("\n").trim();
}

export function compareOutputs(actual: string, expected: string) {
  const left = normalizeOutput(actual);
  const right = normalizeOutput(expected);
  if (left === right) return true;
  if (!/^[\[{]/.test(left) || !/^[\[{]/.test(right)) return false;
  try {
    return isDeepStrictEqual(JSON.parse(left), JSON.parse(right));
  } catch {
    return false;
  }
}

export function executionFailure(result: ExecutionResult): Verdict | undefined {
  if (result.timedOut) return "TIME_LIMIT";
  if (result.memoryLimitExceeded) return "MEMORY_LIMIT";
  if (result.compileError) return "COMPILE_ERROR";
  if (result.wrongAnswer) return "WRONG_ANSWER";
  if (result.code !== 0) return "RUNTIME_ERROR";
}

export async function judgeSubmission(language: string, spec: JudgeSpec, checkpoint?: {
  tokens?: Record<number, string>;
  saveToken: (index: number, token: string) => Promise<void>;
}) {
  let executionTime = 0;
  let memoryUsed = 0;
  let passedCount = 0;
  const testCount = spec.cases.length;
  let verdict: Verdict = testCount > 0 ? "ACCEPTED" : "INTERNAL_ERROR";
  const deadline = AbortSignal.timeout(120_000);

  for (const [index, testCase] of spec.cases.entries()) {
    const savedRun = checkpoint && {
      token: checkpoint.tokens?.[index],
      saveToken: (token: string) => checkpoint.saveToken(index, token),
    };
    const result = await judge0Service.execute(
      language, spec.source, testCase.input, spec.timeLimitMs, spec.memoryLimitMb, deadline, savedRun,
    );
    executionTime += result.executionTime ?? 0;
    memoryUsed = Math.max(memoryUsed, result.memory ?? 0);
    const failure = executionFailure(result);
    if (failure || !compareOutputs(result.stdout, testCase.expectedOutput)) {
      verdict = failure ?? "WRONG_ANSWER";
      break;
    }
    passedCount++;
  }
  return { verdict, passedCount, testCount, executionTime, memoryUsed };
}

