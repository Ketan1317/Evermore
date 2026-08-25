export type SubmissionStatus =
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "TIMEOUT";

export type SubmissionVerdict =
  | "ACCEPTED"
  | "WRONG_ANSWER"
  | "COMPILE_ERROR"
  | "RUNTIME_ERROR"
  | "TIME_LIMIT"
  | "MEMORY_LIMIT"
  | "INTERNAL_ERROR";

export interface CreateSubmissionInput {
  code: string;
  language: string;
  languageVersion?: string;

  problemId: string;
  battleId?: string;
  participantId?: string;
}

export interface SubmissionResponse {
  id: string;

  code: string;
  language: string;

  status: SubmissionStatus;
  verdict: SubmissionVerdict | null;

  executionTime: number | null;
  memoryUsed: number | null;

  createdAt: Date;
}