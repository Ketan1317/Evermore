export interface ExecutionResult {
  stdout: string;
  stderr: string;
  code: number | null;

  compileError: string;

  executionTime?: number;
  memory?: number;
  timedOut?: boolean;
  wrongAnswer?: boolean;
  memoryLimitExceeded?: boolean;
}
