export type StoredWhiteboard = { __tldrawJson: string };
export type EntityId = string | { id?: string; _id?: string };

export interface ActionReply {
  success: boolean;
  error?: string;
  message?: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  role?: "USER" | "SETTER" | "ADMIN";
  name?: string;
  avatarUrl?: string;
  coins: number;
  rating: number;
  totalSolved: number;
  totalBattles: number;
  battlesWon: number;
}

export interface RoomMember {
  userId: EntityId;
  role: "OWNER" | "MEMBER";
  joinedAt: string;
  leftAt?: string | null;
}

export interface Room {
  id: string;
  name: string;
  roomCode: string;
  type: "COLLABORATIVE" | "BATTLE";
  language: string;
  creatorId: EntityId;
  problemId?: string | null;
  codeSnapshot?: string;
  whiteboardSnapshot?: StoredWhiteboard | null;
  members: RoomMember[];
  createdAt: string;
}

export interface BattleParticipant {
  userId: EntityId;
  username: string;
  avatarUrl?: string;
  status: "WAITING" | "READY" | "PLAYING" | "SUBMITTED" | "FINISHED" | "DISCONNECTED";
  score: number;
  rank?: number | null;
  joinedAt: string;
  user?: {
    id: string;
    username: string;
    avatarUrl?: string;
  };
}

export interface Battle {
  id: string;
  status: "WAITING" | "READY" | "RUNNING" | "COMPLETED" | "CANCELLED";
  problemId?: string | null;
  problem?: Problem;
  creatorId: string;
  creator?: {
    id: string;
    username: string;
    avatarUrl?: string;
  };
  maxPlayers: number;
  stakeAmount: number;
  winnerId?: string | null;
  participants: BattleParticipant[];
  timeLimitSeconds: number;
  startedAt?: string | null;
  endedAt?: string | null;
  createdAt: string;
}

export interface Problem {
  id: string;
  externalId: number;
  title: string;
  slug: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topics: string[];
  tags: string[];
  description: string;
  constraints: string[];
  inputFormat?: string;
  outputFormat?: string;
  examples?: { input: string; output: string; explanation?: string }[];
  testCases?: { input: string; expectedOutput: string; isHidden: boolean; explanation?: string }[];
  starterCode?: Record<string, string>;
  functionName?: string;
  className?: string;
  params?: Array<{ name: string; type: string }>;
  returnType?: string;
  executionMode?: "FUNCTION" | "STDIN_STDOUT";
  expectedApproach?: string;
  editorial?: string | null;
  timeLimitMs: number;
  memoryLimitMb: number;
}

export interface TestCaseResult {
  testCaseIndex: number;
  input: string;
  expectedOutput: string;
  actualOutput: string;
  status: "ACCEPTED" | "WRONG_ANSWER" | "COMPILE_ERROR" | "RUNTIME_ERROR" | "TIME_LIMIT" | "MEMORY_LIMIT" | "INTERNAL_ERROR";
  executionTime?: number;
  error?: string;
}

export interface ExecutionResultPayload {
  status: "ACCEPTED" | "WRONG_ANSWER" | "COMPILE_ERROR" | "RUNTIME_ERROR" | "TIME_LIMIT" | "COMPLETED";
  runtime: number;
  compileError?: string;
  runtimeError?: string;
  isCustom?: boolean;
  passedCount: number;
  totalRunCount: number;
  totalTestCaseCount: number;
  testCases: TestCaseResult[];
  runner?: {
    userId: string;
    username: string;
  };
}

export interface WorkspaceSubmitResult {
  status: "ACCEPTED" | "WRONG_ANSWER" | "COMPILE_ERROR" | "RUNTIME_ERROR" | "TIME_LIMIT" | "MEMORY_LIMIT" | "INTERNAL_ERROR";
  runtime: number;
  passedCount: number;
  totalCount: number;
  compileError?: string;
  error?: string;
  runner?: {
    userId: string;
    username: string;
  };
}

export interface ExecutionLockStatus {
  isLocked: boolean;
  state?: "Idle" | "Queued" | "Compiling" | "Running" | "Completed" | "Failed";
  holder?: {
    userId: string;
    username: string;
  };
  runner?: {
    userId: string;
    username: string;
  };
  error?: string;
}

export interface Message {
  id: string;
  roomId: string;
  senderId: EntityId;
  senderName: string;
  senderAvatar?: string;
  content: string;
  createdAt: string;
}
