export type ExecutionStatus =
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "TIMEOUT";

export interface CodeExecutionRequest {
  submissionId: string;

  language: string;
  version?: string;

  code: string;
  stdin?: string;
}

export interface PistonExecutionResult {
  stdout: string;
  stderr: string;
  output: string;

  code: number | null;

  compileError: string;

  executionTime?: number;
  memory?: number;
  timedOut?: boolean;
  memoryLimitExceeded?: boolean;
}

export interface ExecutionResponse {
  id: string;
  submissionId: string;

  status: ExecutionStatus;

  stdout: string | null;
  stderr: string | null;
  compileError: string | null;

  exitCode: number | null;

  executionTime: number | null;
  memoryUsed: number | null;

  startedAt: Date | null;
  completedAt: Date | null;

  createdAt: Date;
}

export interface ExecutionJob {
  executionId: string;
  submissionId: string;

  language: string;
  version?: string;

  code: string;
  stdin?: string;
}