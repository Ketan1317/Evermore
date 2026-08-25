export type BattleStatus =
  | "WAITING"
  | "READY"
  | "RUNNING"
  | "COMPLETED"
  | "CANCELLED";

export type BattleParticipantStatus =
  | "WAITING"
  | "READY"
  | "PLAYING"
  | "SUBMITTED"
  | "FINISHED"
  | "DISCONNECTED";

export interface CreateBattleInput {
  problemId: string;
}

export interface JoinBattleInput {
  battleId: string;
}

export interface BattleParticipant {
  id: string;
  battleId: string;
  userId: string;

  status: BattleParticipantStatus;

  score: number;
  rank: number | null;

  joinedAt: Date;
  finishedAt: Date | null;
}

export interface BattleResponse {
  id: string;
  status: BattleStatus;
  problemId: string;
  creatorId: string;

  maxPlayers: number;

  startedAt: Date | null;
  endedAt: Date | null;

  participants: BattleParticipant[];

  createdAt: Date;
}
