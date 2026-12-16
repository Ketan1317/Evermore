import { isDeepStrictEqual } from "node:util";
import type { PistonExecutionResult } from "../../types/execution.js";
import { pistonService } from "./piston.service.js";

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

export function executionFailure(result: PistonExecutionResult): Verdict | undefined {
  if (result.timedOut) return "TIME_LIMIT";
  if (result.memoryLimitExceeded) return "MEMORY_LIMIT";
  if (result.compileError) return "COMPILE_ERROR";
  if (result.code !== 0) return "RUNTIME_ERROR";
}

export async function judgeSubmission(language: string, spec: JudgeSpec) {
  let executionTime = 0;
  let memoryUsed = 0;
  let passedCount = 0;
  const testCount = spec.cases.length;
  let verdict: Verdict = testCount > 0 ? "ACCEPTED" : "INTERNAL_ERROR";
  const deadline = Date.now() + 120_000;

  for (const testCase of spec.cases) {
    if (Date.now() >= deadline) {
      verdict = "TIME_LIMIT";
      break;
    }
    const result = await pistonService.execute(language, spec.source, testCase.input, spec.timeLimitMs, spec.memoryLimitMb);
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

